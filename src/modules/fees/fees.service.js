const { prisma } = require("../../shared/lib/prisma");
const { HttpError } = require("../../shared/http/errors");

function text(locale, en, bn) {
  return locale === "bn" ? bn : en;
}

function hasBangla(row) {
  const values = [row.name, row.perLabel, row.shortDescription, row.duration, row.listHeading, row.buttonText];
  if (Array.isArray(row.includedItems)) values.push(...row.includedItems);
  return values.some((value) => value && typeof value.bn === "string" && value.bn.trim());
}

function present(row) {
  return {
    id: row.id,
    doctorId: row.doctorId,
    name: row.name,
    type: row.type,
    priceText: row.priceText,
    perLabel: row.perLabel,
    shortDescription: row.shortDescription,
    duration: row.duration,
    highlighted: row.highlighted,
    showOnWebsite: row.showOnWebsite,
    listHeading: row.listHeading,
    includedItems: row.includedItems,
    buttonText: row.buttonText,
    hasBangla: hasBangla(row),
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function editorDoctorId(user) {
  if (!user) return null;
  if (user.role === "DOCTOR" && user.doctorProfile) return user.id;
  if (user.role === "COMPOUNDER" && user.compounderProfile) {
    const grant = await prisma.compounderPermission.findUnique({
      where: {
        compounderId_area: {
          compounderId: user.id,
          area: "FEES",
        },
      },
    });
    if (grant && grant.allowed) return user.compounderProfile.doctorId;
  }
  return null;
}

async function assertCanEdit(user, locale) {
  const doctorId = await editorDoctorId(user);
  if (!doctorId) {
    throw new HttpError(403, text(locale, "You cannot change fees.", "আপনি ফি বদলাতে পারবেন না।"));
  }
  return doctorId;
}

function searchWhere(search) {
  if (!search) return {};
  const match = { string_contains: search, mode: "insensitive" };
  return {
    OR: [
      { name: { path: ["en"], ...match } },
      { name: { path: ["bn"], ...match } },
      { priceText: { contains: search, mode: "insensitive" } },
      { perLabel: { path: ["en"], ...match } },
      { perLabel: { path: ["bn"], ...match } },
    ],
  };
}

async function listFees(query, user) {
  const doctorId = await editorDoctorId(user);
  const where = {
    ...searchWhere(query.search),
    ...(query.type ? { type: query.type } : {}),
    ...(doctorId ? { doctorId } : { showOnWebsite: true }),
  };
  const total = await prisma.feePlan.count({ where });
  const rows = await prisma.feePlan.findMany({
    where,
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    skip: (query.page - 1) * query.limit,
    take: query.limit,
  });
  const showingFrom = total === 0 ? 0 : (query.page - 1) * query.limit + 1;
  const showingTo = Math.min(query.page * query.limit, total);

  return {
    items: rows.map(present),
    page: query.page,
    limit: query.limit,
    total,
    showingFrom: showingFrom > total ? 0 : showingFrom,
    showingTo: showingFrom > total ? 0 : showingTo,
  };
}

async function getFee(id, user, locale) {
  const fee = await prisma.feePlan.findUnique({ where: { id } });
  if (!fee) throw new HttpError(404, text(locale, "Fee not found.", "ফি পাওয়া যায়নি।"));
  if (!fee.showOnWebsite) {
    const doctorId = await editorDoctorId(user);
    if (doctorId !== fee.doctorId) {
      throw new HttpError(404, text(locale, "Fee not found.", "ফি পাওয়া যায়নি।"));
    }
  }
  return present(fee);
}

async function createFee(user, body, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const last = await prisma.feePlan.findFirst({
    where: { doctorId },
    orderBy: { sortOrder: "desc" },
  });
  const fee = await prisma.$transaction(async (tx) => {
    if (body.highlighted) {
      await tx.feePlan.updateMany({
        where: { doctorId, type: body.type, highlighted: true },
        data: { highlighted: false },
      });
    }
    return tx.feePlan.create({
      data: {
        doctorId,
        name: body.name,
        type: body.type,
        priceText: body.priceText,
        perLabel: body.perLabel,
        shortDescription: body.shortDescription || null,
        duration: body.duration || null,
        highlighted: body.highlighted ?? false,
        showOnWebsite: body.showOnWebsite ?? true,
        listHeading: body.listHeading || null,
        includedItems: body.includedItems || [],
        ...(body.buttonText ? { buttonText: body.buttonText } : {}),
        sortOrder: last ? last.sortOrder + 1 : 0,
      },
    });
  });
  return present(fee);
}

async function updateFee(user, id, body, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const existing = await prisma.feePlan.findUnique({ where: { id } });
  if (!existing || existing.doctorId !== doctorId) {
    throw new HttpError(404, text(locale, "Fee not found.", "ফি পাওয়া যায়নি।"));
  }

  const type = body.type || existing.type;
  const highlighted = body.highlighted !== undefined ? body.highlighted : existing.highlighted;
  const fee = await prisma.$transaction(async (tx) => {
    if (highlighted) {
      await tx.feePlan.updateMany({
        where: { doctorId, type, highlighted: true, id: { not: id } },
        data: { highlighted: false },
      });
    }
    return tx.feePlan.update({
      where: { id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.type !== undefined ? { type: body.type } : {}),
        ...(body.priceText !== undefined ? { priceText: body.priceText } : {}),
        ...(body.perLabel !== undefined ? { perLabel: body.perLabel } : {}),
        ...(body.shortDescription !== undefined ? { shortDescription: body.shortDescription } : {}),
        ...(body.duration !== undefined ? { duration: body.duration } : {}),
        ...(body.highlighted !== undefined ? { highlighted: body.highlighted } : {}),
        ...(body.showOnWebsite !== undefined ? { showOnWebsite: body.showOnWebsite } : {}),
        ...(body.listHeading !== undefined ? { listHeading: body.listHeading } : {}),
        ...(body.includedItems !== undefined ? { includedItems: body.includedItems } : {}),
        ...(body.buttonText !== undefined ? { buttonText: body.buttonText } : {}),
      },
    });
  });
  return present(fee);
}

async function deleteFee(user, id, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const existing = await prisma.feePlan.findUnique({ where: { id } });
  if (!existing || existing.doctorId !== doctorId) {
    throw new HttpError(404, text(locale, "Fee not found.", "ফি পাওয়া যায়নি।"));
  }
  await prisma.feePlan.delete({ where: { id } });
  return { message: text(locale, "Fee deleted.", "ফি মুছে ফেলা হয়েছে।") };
}

module.exports = {
  listFees,
  getFee,
  createFee,
  updateFee,
  deleteFee,
};
