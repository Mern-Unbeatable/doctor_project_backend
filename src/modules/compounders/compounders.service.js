const { prisma } = require("../../shared/lib/prisma");
const { HttpError } = require("../../shared/http/errors");
const { normalizePhone } = require("../../shared/phone");
const { PERMISSIONS, defaultPermissionRows, permissionView } = require("../../shared/constants/permissions");

const compounderInclude = {
  user: { select: { phone: true, countryCode: true, email: true, isActive: true } },
  chamber: { select: { name: true } },
  permissions: { select: { area: true, allowed: true } },
};

function text(locale, en, bn) {
  return locale === "bn" ? bn : en;
}

function present(row, withPermissions) {
  const permissions = permissionView(row.permissions);
  const card = {
    id: row.id,
    fullName: row.fullName,
    phone: row.user.phone,
    countryCode: row.user.countryCode,
    email: row.user.email,
    status: row.status,
    chamberId: row.chamberId,
    chamberName: row.chamber ? row.chamber.name : null,
    canRecordCollections: Boolean(row.chamberId),
    enabledCount: permissions.enabledCount,
    areaCount: permissions.areaCount,
    createdAt: row.createdAt,
  };
  if (withPermissions) {
    card.groups = permissions.groups;
  }
  return card;
}

function assertDoctor(user, locale) {
  if (user && user.role === "DOCTOR" && user.doctorProfile) return user.id;
  throw new HttpError(403, text(locale, "You cannot change compounders.", "আপনি কম্পাউন্ডার বদলাতে পারবেন না।"));
}

function requirePhone(value, locale) {
  const phone = normalizePhone(value);
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 6 || digits.length > 15) {
    throw new HttpError(400, text(locale, "phone is not valid.", "phone সঠিক নয়।"));
  }
  return phone;
}

function countryCode(phone) {
  return phone.startsWith("+880") ? "+880" : null;
}

async function ownChamber(doctorId, chamberId, locale) {
  if (chamberId === undefined) return undefined;
  if (!chamberId) return null;
  const chamber = await prisma.chamber.findFirst({
    where: { id: chamberId, doctorId },
    select: { id: true },
  });
  if (!chamber) throw new HttpError(400, text(locale, "chamberId is not valid.", "chamberId সঠিক নয়।"));
  return chamber.id;
}

function conflict(error, locale) {
  if (!error || error.code !== "P2002") return null;
  const target = Array.isArray(error.meta && error.meta.target) ? error.meta.target.join(" ") : "";
  if (target.includes("email")) {
    return new HttpError(409, text(locale, "That email is already in use.", "এই ইমেইল আগে থেকে আছে।"));
  }
  if (target.includes("phone")) {
    return new HttpError(409, text(locale, "That phone is already in use.", "এই ফোন নম্বর আগে থেকে আছে।"));
  }
  return new HttpError(409, text(locale, "That compounder already exists.", "এই কম্পাউন্ডার আগে থেকে আছে।"));
}

async function findOwn(doctorId, id) {
  return prisma.compounderProfile.findFirst({
    where: { id, doctorId },
    include: compounderInclude,
  });
}

async function listCompounders(user, locale) {
  const doctorId = assertDoctor(user, locale);
  const rows = await prisma.compounderProfile.findMany({
    where: { doctorId },
    include: compounderInclude,
    orderBy: [{ fullName: "asc" }, { createdAt: "asc" }],
  });
  return { items: rows.map((row) => present(row, false)) };
}

async function getCompounder(user, id, locale) {
  const doctorId = assertDoctor(user, locale);
  const row = await findOwn(doctorId, id);
  if (!row) throw new HttpError(404, text(locale, "Compounder not found.", "কম্পাউন্ডার পাওয়া যায়নি।"));
  return present(row, true);
}

async function createCompounder(user, body, locale) {
  const doctorId = assertDoctor(user, locale);
  const phone = requirePhone(body.phone, locale);
  const chamberId = await ownChamber(doctorId, body.chamberId || null, locale);
  try {
    const row = await prisma.user.create({
      data: {
        role: "COMPOUNDER",
        phone,
        countryCode: countryCode(phone),
        email: body.email || null,
        isActive: true,
        compounderProfile: {
          create: {
            doctorId,
            fullName: body.fullName,
            status: "ACTIVE",
            chamberId,
            permissions: { create: defaultPermissionRows() },
          },
        },
      },
      include: { compounderProfile: { include: compounderInclude } },
    });
    return present({ ...row.compounderProfile, user: row.compounderProfile.user });
  } catch (error) {
    const http = conflict(error, locale);
    if (http) throw http;
    throw error;
  }
}

async function updateCompounder(user, id, body, locale) {
  const doctorId = assertDoctor(user, locale);
  const existing = await findOwn(doctorId, id);
  if (!existing) throw new HttpError(404, text(locale, "Compounder not found.", "কম্পাউন্ডার পাওয়া যায়নি।"));
  const phone = body.phone === undefined ? undefined : requirePhone(body.phone, locale);
  const chamberId = await ownChamber(doctorId, body.chamberId, locale);
  try {
    const profileData = {};
    if (body.fullName !== undefined) profileData.fullName = body.fullName;
    if (chamberId !== undefined) profileData.chamberId = chamberId;
    if (Object.keys(profileData).length) {
      await prisma.compounderProfile.update({
        where: { id: existing.id },
        data: profileData,
      });
    }
    const userData = {};
    if (phone !== undefined) {
      userData.phone = phone;
      userData.countryCode = countryCode(phone);
    }
    if (body.email !== undefined) userData.email = body.email;
    if (Object.keys(userData).length) {
      await prisma.user.update({ where: { id: existing.id }, data: userData });
    }
  } catch (error) {
    const http = conflict(error, locale);
    if (http) throw http;
    throw error;
  }
  return present(await findOwn(doctorId, id), false);
}

async function savePermissions(user, id, body, locale) {
  const doctorId = assertDoctor(user, locale);
  const existing = await findOwn(doctorId, id);
  if (!existing) throw new HttpError(404, text(locale, "Compounder not found.", "কম্পাউন্ডার পাওয়া যায়নি।"));
  const sent = new Map(body.permissions.map((item) => [item.area, item.allowed]));
  const known = new Set(PERMISSIONS.map((item) => item.area));
  if (sent.size !== known.size || [...sent.keys()].some((area) => !known.has(area))) {
    throw new HttpError(400, text(locale, "permissions is not valid.", "permissions সঠিক নয়।"));
  }
  await prisma.$transaction(
    PERMISSIONS.map((item) =>
      prisma.compounderPermission.upsert({
        where: { compounderId_area: { compounderId: existing.id, area: item.area } },
        update: { allowed: sent.get(item.area) },
        create: { compounderId: existing.id, area: item.area, allowed: sent.get(item.area) },
      }),
    ),
  );
  return present(await findOwn(doctorId, id), true);
}

async function setCompounderStatus(user, id, body, locale) {
  const doctorId = assertDoctor(user, locale);
  const existing = await findOwn(doctorId, id);
  if (!existing) throw new HttpError(404, text(locale, "Compounder not found.", "কম্পাউন্ডার পাওয়া যায়নি।"));
  const active = body.status === "ACTIVE";
  await prisma.$transaction([
    prisma.compounderProfile.update({ where: { id: existing.id }, data: { status: body.status } }),
    prisma.user.update({ where: { id: existing.id }, data: { isActive: active } }),
    ...(active ? [] : [prisma.session.deleteMany({ where: { userId: existing.id } })]),
  ]);
  return present(await findOwn(doctorId, id), false);
}

module.exports = {
  listCompounders,
  getCompounder,
  createCompounder,
  updateCompounder,
  savePermissions,
  setCompounderStatus,
};
