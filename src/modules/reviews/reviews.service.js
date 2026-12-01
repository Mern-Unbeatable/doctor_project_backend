const { prisma } = require("../../shared/lib/prisma");
const { HttpError } = require("../../shared/http/errors");

function text(locale, en, bn) {
  return locale === "bn" ? bn : en;
}

function hasBangla(row) {
  return [row.body, row.label].some((value) => value && typeof value.bn === "string" && value.bn.trim());
}

function present(row) {
  return {
    id: row.id,
    doctorId: row.doctorId,
    body: row.body,
    patientName: row.patientName,
    label: row.label,
    rating: row.rating,
    ratingText: row.rating.toFixed(1),
    hasBangla: hasBangla(row),
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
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
  throw new HttpError(403, text(locale, "You cannot change reviews.", "আপনি রিভিউ বদলাতে পারবেন না।"));
}

function searchWhere(search) {
  if (!search) return {};
  const match = { string_contains: search, mode: "insensitive" };
  return {
    OR: [
      { patientName: { contains: search, mode: "insensitive" } },
      { body: { path: ["en"], ...match } },
      { body: { path: ["bn"], ...match } },
      { label: { path: ["en"], ...match } },
      { label: { path: ["bn"], ...match } },
    ],
  };
}

async function listReviews({ search, page, limit }) {
  const where = searchWhere(search);
  const total = await prisma.review.count({ where });
  const rows = await prisma.review.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { sortOrder: "desc" }],
    skip: (page - 1) * limit,
    take: limit,
  });
  const showingFrom = total === 0 ? 0 : (page - 1) * limit + 1;
  const showingTo = Math.min(page * limit, total);

  return {
    items: rows.map(present),
    page,
    limit,
    total,
    showingFrom: showingFrom > total ? 0 : showingFrom,
    showingTo: showingFrom > total ? 0 : showingTo,
  };
}

async function getReview(id, locale) {
  const review = await prisma.review.findUnique({ where: { id } });
  if (!review) throw new HttpError(404, text(locale, "Review not found.", "রিভিউ পাওয়া যায়নি।"));
  return present(review);
}

async function createReview(user, body, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const last = await prisma.review.findFirst({
    where: { doctorId },
    orderBy: { sortOrder: "desc" },
  });
  const review = await prisma.review.create({
    data: {
      doctorId,
      body: body.body,
      patientName: body.patientName,
      label: body.label || null,
      rating: body.rating,
      sortOrder: last ? last.sortOrder + 1 : 0,
    },
  });
  return present(review);
}

async function updateReview(user, id, body, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const existing = await prisma.review.findUnique({ where: { id } });
  if (!existing || existing.doctorId !== doctorId) {
    throw new HttpError(404, text(locale, "Review not found.", "রিভিউ পাওয়া যায়নি।"));
  }
  const review = await prisma.review.update({
    where: { id },
    data: {
      ...(body.body !== undefined ? { body: body.body } : {}),
      ...(body.patientName !== undefined ? { patientName: body.patientName } : {}),
      ...(body.label !== undefined ? { label: body.label } : {}),
      ...(body.rating !== undefined ? { rating: body.rating } : {}),
    },
  });
  return present(review);
}

async function deleteReview(user, id, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const existing = await prisma.review.findUnique({ where: { id } });
  if (!existing || existing.doctorId !== doctorId) {
    throw new HttpError(404, text(locale, "Review not found.", "রিভিউ পাওয়া যায়নি।"));
  }
  await prisma.review.delete({ where: { id } });
  return { message: text(locale, "Review deleted.", "রিভিউ মুছে ফেলা হয়েছে।") };
}

module.exports = {
  listReviews,
  getReview,
  createReview,
  updateReview,
  deleteReview,
};
