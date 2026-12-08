const { prisma } = require("../../shared/lib/prisma");
const { HttpError } = require("../../shared/http/errors");
const { ownImageUrl, removeStoredImage, saveImage } = require("../../shared/uploads");

const DAY_ORDER = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
const DAY_SHORT = {
  SUNDAY: "Sun",
  MONDAY: "Mon",
  TUESDAY: "Tue",
  WEDNESDAY: "Wed",
  THURSDAY: "Thu",
  FRIDAY: "Fri",
  SATURDAY: "Sat",
};

function text(locale, en, bn) {
  return locale === "bn" ? bn : en;
}

function clockText(value) {
  const [hourText, minute] = value.split(":");
  const hour = Number(hourText);
  const suffix = hour >= 12 ? "PM" : "AM";
  const twelve = hour % 12 || 12;
  return `${String(twelve).padStart(2, "0")}:${minute} ${suffix}`;
}

function hasBangla(row) {
  return [row.name, row.address, row.imageAlt].some(
    (value) => value && typeof value.bn === "string" && value.bn.trim(),
  );
}

const CHARGE_TEXT = {
  NONE: "No charge",
  FIXED: "Fixed amount for each patient",
  PERCENT: "Percentage of the amount collected",
};

function money(value) {
  const amount = Number(value);
  return Number.isInteger(amount) ? amount : Math.round(amount * 100) / 100;
}

function present(row, revealHospital) {
  const openDays = DAY_ORDER.filter((day) => row.openDays.includes(day));
  const chamber = {
    id: row.id,
    doctorId: row.doctorId,
    name: row.name,
    address: row.address,
    offlineFeeText: row.offlineFeeText,
    openDays,
    openDaysText: openDays.map((day) => DAY_SHORT[day]).join(", "),
    opensAt: row.opensAt,
    closesAt: row.closesAt,
    opensAtText: clockText(row.opensAt),
    closesAtText: clockText(row.closesAt),
    imageUrl: row.imageUrl,
    imageAlt: row.imageAlt,
    hasBangla: hasBangla(row),
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
  if (!revealHospital) return chamber;
  return {
    ...chamber,
    hospitalCharge: row.hospitalCharge,
    hospitalChargeText: CHARGE_TEXT[row.hospitalCharge] || "No charge",
    hospitalChargeAmount: money(row.hospitalChargeAmount),
  };
}

async function hospitalViewerId(user) {
  if (!user) return null;
  if (user.role === "DOCTOR" && user.doctorProfile) return user.id;
  if (user.role === "COMPOUNDER" && user.compounderProfile) {
    const grant = await prisma.compounderPermission.findUnique({
      where: {
        compounderId_area: {
          compounderId: user.id,
          area: "PRACTICE_INFO",
        },
      },
    });
    if (grant && grant.allowed) return user.compounderProfile.doctorId;
  }
  return null;
}

function storedCharge(type, amount) {
  const hospitalCharge = type || "NONE";
  if (hospitalCharge === "NONE") return { hospitalCharge, hospitalChargeAmount: 0 };
  const hospitalChargeAmount = amount === undefined ? 0 : amount;
  if (hospitalCharge === "PERCENT" && hospitalChargeAmount > 100) {
    throw new HttpError(400, "hospitalChargeAmount is not valid.");
  }
  return { hospitalCharge, hospitalChargeAmount };
}

async function assertCanEdit(user, locale) {
  if (user.role === "DOCTOR" && user.doctorProfile) return user.id;
  if (user.role === "COMPOUNDER" && user.compounderProfile) {
    const grant = await prisma.compounderPermission.findUnique({
      where: {
        compounderId_area: {
          compounderId: user.id,
          area: "PRACTICE_INFO",
        },
      },
    });
    if (grant && grant.allowed) return user.compounderProfile.doctorId;
  }
  throw new HttpError(403, text(locale, "You cannot change chambers.", "আপনি চেম্বার বদলাতে পারবেন না।"));
}

function searchWhere(search) {
  if (!search) return {};
  const match = { string_contains: search, mode: "insensitive" };
  return {
    OR: [
      { name: { path: ["en"], ...match } },
      { name: { path: ["bn"], ...match } },
      { address: { path: ["en"], ...match } },
      { address: { path: ["bn"], ...match } },
    ],
  };
}

async function listChambers(user, { search, page, limit }) {
  const where = searchWhere(search);
  const viewerId = await hospitalViewerId(user);
  const total = await prisma.chamber.count({ where });
  const rows = await prisma.chamber.findMany({
    where,
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    skip: (page - 1) * limit,
    take: limit,
  });
  const showingFrom = total === 0 ? 0 : (page - 1) * limit + 1;
  const showingTo = Math.min(page * limit, total);

  return {
    items: rows.map((row) => present(row, viewerId !== null && row.doctorId === viewerId)),
    page,
    limit,
    total,
    showingFrom: showingFrom > total ? 0 : showingFrom,
    showingTo: showingFrom > total ? 0 : showingTo,
  };
}

async function getChamber(user, id, locale) {
  const chamber = await prisma.chamber.findUnique({ where: { id } });
  if (!chamber) throw new HttpError(404, text(locale, "Chamber not found.", "চেম্বার পাওয়া যায়নি।"));
  const viewerId = await hospitalViewerId(user);
  return present(chamber, viewerId !== null && chamber.doctorId === viewerId);
}

function imageValue(body, locale, baseUrl) {
  if (body.imageUrl === undefined) return undefined;
  if (body.imageUrl === null || body.imageUrl === "") return null;
  const url = ownImageUrl(body.imageUrl, baseUrl);
  if (!url) {
    throw new HttpError(
      400,
      text(locale, "Upload the image to this server.", "ছবি এই সার্ভারে আপলোড করতে হবে।"),
    );
  }
  return url;
}

async function createChamber(user, body, file, locale, baseUrl) {
  const doctorId = await assertCanEdit(user, locale);
  let uploaded = null;

  try {
    if (file) uploaded = await saveImage(file, "chambers", baseUrl);
    const imageUrl = uploaded || imageValue(body, locale, baseUrl) || null;
    const last = await prisma.chamber.findFirst({
      where: { doctorId },
      orderBy: { sortOrder: "desc" },
    });
    const chamber = await prisma.chamber.create({
      data: {
        doctorId,
        name: body.name,
        address: body.address,
        offlineFeeText: body.offlineFeeText,
        ...storedCharge(body.hospitalCharge, body.hospitalChargeAmount),
        openDays: body.openDays,
        opensAt: body.opensAt,
        closesAt: body.closesAt,
        imageUrl,
        imageAlt: body.imageAlt || null,
        sortOrder: last ? last.sortOrder + 1 : 0,
      },
    });
    return present(chamber, true);
  } catch (error) {
    if (uploaded) await removeStoredImage(uploaded);
    throw error;
  }
}

async function updateChamber(user, id, body, file, locale, baseUrl) {
  const doctorId = await assertCanEdit(user, locale);
  const existing = await prisma.chamber.findUnique({ where: { id } });
  if (!existing || existing.doctorId !== doctorId) {
    throw new HttpError(404, text(locale, "Chamber not found.", "চেম্বার পাওয়া যায়নি।"));
  }

  const opensAt = body.opensAt || existing.opensAt;
  const closesAt = body.closesAt || existing.closesAt;
  if (closesAt <= opensAt) {
    throw new HttpError(400, text(locale, "closesAt is not valid.", "closesAt সঠিক নয়।"));
  }

  let uploaded = null;
  try {
    if (file) uploaded = await saveImage(file, "chambers", baseUrl);
    const imageUrl = uploaded || (body.imageUrl !== undefined ? imageValue(body, locale, baseUrl) : existing.imageUrl);
    const charge =
      body.hospitalCharge !== undefined || body.hospitalChargeAmount !== undefined
        ? storedCharge(
            body.hospitalCharge !== undefined ? body.hospitalCharge : existing.hospitalCharge,
            body.hospitalChargeAmount !== undefined ? body.hospitalChargeAmount : money(existing.hospitalChargeAmount),
          )
        : null;
    const chamber = await prisma.chamber.update({
      where: { id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.address !== undefined ? { address: body.address } : {}),
        ...(body.offlineFeeText !== undefined ? { offlineFeeText: body.offlineFeeText } : {}),
        ...(charge ? charge : {}),
        ...(body.openDays !== undefined ? { openDays: body.openDays } : {}),
        ...(body.opensAt !== undefined ? { opensAt: body.opensAt } : {}),
        ...(body.closesAt !== undefined ? { closesAt: body.closesAt } : {}),
        ...(body.imageAlt !== undefined ? { imageAlt: body.imageAlt } : {}),
        imageUrl,
      },
    });
    if (existing.imageUrl && existing.imageUrl !== imageUrl) {
      await removeStoredImage(existing.imageUrl);
    }
    return present(chamber, true);
  } catch (error) {
    if (uploaded) await removeStoredImage(uploaded);
    throw error;
  }
}

async function deleteChamber(user, id, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const existing = await prisma.chamber.findUnique({ where: { id } });
  if (!existing || existing.doctorId !== doctorId) {
    throw new HttpError(404, text(locale, "Chamber not found.", "চেম্বার পাওয়া যায়নি।"));
  }
  await prisma.chamber.delete({ where: { id } });
  await removeStoredImage(existing.imageUrl);
  return { message: text(locale, "Chamber deleted.", "চেম্বার মুছে ফেলা হয়েছে।") };
}

async function moveChamber(user, id, direction, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const rows = await prisma.chamber.findMany({
    where: { doctorId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  const index = rows.findIndex((row) => row.id === id);
  if (index < 0) throw new HttpError(404, text(locale, "Chamber not found.", "চেম্বার পাওয়া যায়নি।"));

  const needsOrder = rows.some((row, position) => row.sortOrder !== position);
  if (needsOrder) {
    await prisma.$transaction(
      rows.map((row, position) =>
        prisma.chamber.update({ where: { id: row.id }, data: { sortOrder: position } }),
      ),
    );
    rows.forEach((row, position) => {
      row.sortOrder = position;
    });
  }

  const swapIndex = direction === "up" ? index - 1 : index + 1;
  if (swapIndex < 0 || swapIndex >= rows.length) return present(rows[index], true);

  const current = rows[index];
  const neighbor = rows[swapIndex];
  await prisma.$transaction([
    prisma.chamber.update({ where: { id: current.id }, data: { sortOrder: neighbor.sortOrder } }),
    prisma.chamber.update({ where: { id: neighbor.id }, data: { sortOrder: current.sortOrder } }),
  ]);

  return present({ ...current, sortOrder: neighbor.sortOrder }, true);
}

module.exports = {
  listChambers,
  getChamber,
  createChamber,
  updateChamber,
  deleteChamber,
  moveChamber,
};
