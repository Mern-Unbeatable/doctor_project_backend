const { prisma } = require("../../shared/lib/prisma");
const { HttpError } = require("../../shared/http/errors");

const PAGE_SIZE = 6;
const HOME_COUNT = 4;

function text(locale, en, bn) {
  return locale === "bn" ? bn : en;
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
  throw new HttpError(403, text(locale, "You cannot change FAQ.", "আপনি FAQ বদলাতে পারবেন না।"));
}

function searchWhere(search) {
  if (!search) return {};
  const match = { string_contains: search, mode: "insensitive" };
  return {
    OR: [
      { question: { path: ["en"], ...match } },
      { question: { path: ["bn"], ...match } },
      { answer: { path: ["en"], ...match } },
      { answer: { path: ["bn"], ...match } },
    ],
  };
}

async function homeIdSet(doctorIds) {
  const ids = new Set();
  for (const doctorId of doctorIds) {
    const rows = await prisma.faq.findMany({
      where: { doctorId },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      take: HOME_COUNT,
      select: { id: true },
    });
    for (const row of rows) ids.add(row.id);
  }
  return ids;
}

function present(faq, homeIds) {
  return {
    id: faq.id,
    doctorId: faq.doctorId,
    question: faq.question,
    answer: faq.answer,
    sortOrder: faq.sortOrder,
    onHomePage: homeIds.has(faq.id),
    createdAt: faq.createdAt,
    updatedAt: faq.updatedAt,
  };
}

async function listFaqs({ search, page, limit, home }, locale) {
  if (home) {
    const rows = await prisma.faq.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    const byDoctor = new Map();
    for (const row of rows) {
      const bucket = byDoctor.get(row.doctorId) || [];
      if (bucket.length < HOME_COUNT) bucket.push(row);
      byDoctor.set(row.doctorId, bucket);
    }
    const items = [...byDoctor.values()].flat();
    const homeIds = new Set(items.map((item) => item.id));
    return {
      items: items.map((item) => present(item, homeIds)),
      page: 1,
      limit: HOME_COUNT,
      total: items.length,
      showingFrom: items.length ? 1 : 0,
      showingTo: items.length,
    };
  }

  const where = searchWhere(search);
  const total = await prisma.faq.count({ where });
  const rows = await prisma.faq.findMany({
    where,
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    skip: (page - 1) * limit,
    take: limit,
  });
  const homeIds = await homeIdSet([...new Set(rows.map((row) => row.doctorId))]);
  const showingFrom = total === 0 ? 0 : (page - 1) * limit + 1;
  const showingTo = Math.min(page * limit, total);

  return {
    items: rows.map((row) => present(row, homeIds)),
    page,
    limit,
    total,
    showingFrom: showingFrom > total ? 0 : showingFrom,
    showingTo: showingFrom > total ? 0 : showingTo,
  };
}

async function getFaq(id, locale) {
  const faq = await prisma.faq.findUnique({ where: { id } });
  if (!faq) throw new HttpError(404, text(locale, "FAQ not found.", "FAQ পাওয়া যায়নি।"));
  const homeIds = await homeIdSet([faq.doctorId]);
  return present(faq, homeIds);
}

async function createFaq(user, body, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const last = await prisma.faq.findFirst({
    where: { doctorId },
    orderBy: { sortOrder: "desc" },
  });
  const faq = await prisma.faq.create({
    data: {
      doctorId,
      question: body.question,
      answer: body.answer,
      sortOrder: body.sortOrder ?? (last ? last.sortOrder + 1 : 0),
    },
  });
  const homeIds = await homeIdSet([doctorId]);
  return present(faq, homeIds);
}

async function updateFaq(user, id, body, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const existing = await prisma.faq.findUnique({ where: { id } });
  if (!existing || existing.doctorId !== doctorId) {
    throw new HttpError(404, text(locale, "FAQ not found.", "FAQ পাওয়া যায়নি।"));
  }
  const faq = await prisma.faq.update({
    where: { id },
    data: {
      ...(body.question !== undefined ? { question: body.question } : {}),
      ...(body.answer !== undefined ? { answer: body.answer } : {}),
      ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
    },
  });
  const homeIds = await homeIdSet([doctorId]);
  return present(faq, homeIds);
}

async function deleteFaq(user, id, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const existing = await prisma.faq.findUnique({ where: { id } });
  if (!existing || existing.doctorId !== doctorId) {
    throw new HttpError(404, text(locale, "FAQ not found.", "FAQ পাওয়া যায়নি।"));
  }
  await prisma.faq.delete({ where: { id } });
  return { message: text(locale, "FAQ deleted.", "FAQ মুছে ফেলা হয়েছে।") };
}

module.exports = {
  PAGE_SIZE,
  listFaqs,
  getFaq,
  createFaq,
  updateFaq,
  deleteFaq,
};
