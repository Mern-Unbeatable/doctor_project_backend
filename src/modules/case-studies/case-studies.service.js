const { prisma } = require("../../shared/lib/prisma");
const { HttpError } = require("../../shared/http/errors");
const { ownImageUrl, removeStoredImage, saveImage } = require("../../shared/uploads");

const BLANK = { en: "", bn: "" };
const includeSections = { sections: { orderBy: [{ placement: "asc" }, { sortOrder: "asc" }] } };

function text(locale, en, bn) {
  return locale === "bn" ? bn : en;
}

function hasBanglaValue(value) {
  return Boolean(value && typeof value.bn === "string" && value.bn.trim());
}

function hasBangla(row) {
  const values = [row.title, row.imageAlt, row.treatmentHeading, row.treatmentLead, row.treatmentImageAlt];
  if (Array.isArray(row.treatmentItems)) values.push(...row.treatmentItems);
  for (const section of row.sections || []) values.push(section.heading, section.body);
  return values.some(hasBanglaValue);
}

function sectionRows(sections, placement) {
  return sections.map((section, sortOrder) => ({
    placement,
    sortOrder,
    heading: section.heading,
    body: section.body,
  }));
}

function presentSections(sections, placement) {
  return (sections || [])
    .filter((section) => section.placement === placement)
    .map((section) => ({
      id: section.id,
      heading: section.heading,
      body: section.body,
      sortOrder: section.sortOrder,
    }));
}

function present(row, summary) {
  const card = {
    id: row.id,
    doctorId: row.doctorId,
    slug: row.slug,
    title: row.title,
    imageUrl: row.imageUrl,
    imageAlt: row.imageAlt,
    hasBangla: hasBangla(row),
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
  if (summary) return card;
  return {
    ...card,
    sections: presentSections(row.sections, "MAIN"),
    treatmentHeading: row.treatmentHeading,
    treatmentLead: row.treatmentLead,
    treatmentItems: row.treatmentItems || [],
    treatmentImageUrl: row.treatmentImageUrl,
    treatmentImageAlt: row.treatmentImageAlt,
    closingSections: presentSections(row.sections, "CLOSING"),
  };
}

function searchWhere(search) {
  if (!search) return {};
  const match = { string_contains: search, mode: "insensitive" };
  return {
    OR: [
      { title: { path: ["en"], ...match } },
      { title: { path: ["bn"], ...match } },
      { slug: { contains: search, mode: "insensitive" } },
    ],
  };
}

function slugify(value) {
  const slug = String(value || "")
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return slug || "case-study";
}

async function uniqueSlug(doctorId, title) {
  const base = slugify(title.en || title.bn);
  let slug = base;
  let count = 2;
  while (await prisma.caseStudy.findFirst({ where: { doctorId, slug }, select: { id: true } })) {
    slug = `${base}-${count}`;
    count += 1;
  }
  return slug;
}

async function editorDoctorId(user) {
  if (!user) return null;
  if (user.role === "DOCTOR" && user.doctorProfile) return user.id;
  if (user.role === "COMPOUNDER" && user.compounderProfile) {
    const grant = await prisma.compounderPermission.findUnique({
      where: { compounderId_area: { compounderId: user.id, area: "PUBLICATIONS" } },
    });
    if (grant && grant.allowed) return user.compounderProfile.doctorId;
  }
  return null;
}

async function assertCanEdit(user, locale) {
  const doctorId = await editorDoctorId(user);
  if (!doctorId) {
    throw new HttpError(403, text(locale, "You cannot change case studies.", "আপনি কেস স্টাডি বদলাতে পারবেন না।"));
  }
  return doctorId;
}

const IMAGES = [
  { file: "image", urlKey: "imageUrl", column: "imageUrl", required: true },
  { file: "treatmentImage", urlKey: "treatmentImageUrl", column: "treatmentImageUrl", required: true },
];

async function resolveImages(files, body, existing, baseUrl, locale, uploaded, creating) {
  const data = {};
  const previous = [];
  for (const slot of IMAGES) {
    const file = files[slot.file];
    const bodyUrl = body[slot.urlKey];
    const current = existing ? existing[slot.column] : null;
    if (file) {
      const url = await saveImage(file, "case-studies", baseUrl);
      uploaded.push(url);
      data[slot.column] = url;
      if (current && current !== url) previous.push(current);
      continue;
    }
    if (creating && slot.required) {
      throw new HttpError(400, text(locale, `${slot.file} is not valid.`, `${slot.file} সঠিক নয়।`));
    }
    if (bodyUrl === undefined) continue;
    if (bodyUrl === null) {
      data[slot.column] = null;
      if (current) previous.push(current);
      continue;
    }
    const url = ownImageUrl(bodyUrl, baseUrl);
    if (!url) {
      throw new HttpError(400, text(locale, "Upload the image to this server.", "ছবি এই সার্ভারে আপলোড করতে হবে।"));
    }
    data[slot.column] = url;
    if (current && current !== url) previous.push(current);
  }
  return { data, previous };
}

async function listCaseStudies(query) {
  const where = searchWhere(query.search);
  const total = await prisma.caseStudy.count({ where });
  const rows = await prisma.caseStudy.findMany({
    where,
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    skip: (query.page - 1) * query.limit,
    take: query.limit,
    include: includeSections,
  });
  const showingFrom = total === 0 ? 0 : (query.page - 1) * query.limit + 1;
  const showingTo = Math.min(query.page * query.limit, total);
  return {
    items: rows.map((row) => present(row, true)),
    page: query.page,
    limit: query.limit,
    total,
    showingFrom: showingFrom > total ? 0 : showingFrom,
    showingTo: showingFrom > total ? 0 : showingTo,
  };
}

async function getCaseStudy(key, locale) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const row = uuid.test(key)
    ? await prisma.caseStudy.findUnique({ where: { id: key }, include: includeSections })
    : await prisma.caseStudy.findFirst({ where: { slug: key }, include: includeSections });
  if (!row) throw new HttpError(404, text(locale, "Case study not found.", "কেস স্টাডি পাওয়া যায়নি।"));
  return present(row);
}

async function createCaseStudy(user, body, files, baseUrl, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const uploaded = [];
  try {
    const images = await resolveImages(files, body, null, baseUrl, locale, uploaded, true);
    const row = await prisma.caseStudy.create({
      data: {
        doctorId,
        slug: await uniqueSlug(doctorId, body.title),
        title: body.title,
        imageAlt: body.imageAlt || null,
        treatmentHeading: body.treatmentHeading,
        treatmentLead: body.treatmentLead || BLANK,
        treatmentItems: body.treatmentItems,
        treatmentImageAlt: body.treatmentImageAlt || null,
        ...images.data,
        sections: {
          create: [
            ...sectionRows(body.sections, "MAIN"),
            ...sectionRows(body.closingSections, "CLOSING"),
          ],
        },
        sortOrder:
          ((await prisma.caseStudy.findFirst({
            where: { doctorId },
            orderBy: { sortOrder: "desc" },
            select: { sortOrder: true },
          }))?.sortOrder ?? -1) + 1,
      },
      include: includeSections,
    });
    return present(row);
  } catch (error) {
    await Promise.all(uploaded.map((url) => removeStoredImage(url)));
    throw error;
  }
}

async function updateCaseStudy(user, id, body, files, baseUrl, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const existing = await prisma.caseStudy.findUnique({ where: { id }, include: includeSections });
  if (!existing || existing.doctorId !== doctorId) {
    throw new HttpError(404, text(locale, "Case study not found.", "কেস স্টাডি পাওয়া যায়নি।"));
  }
  const uploaded = [];
  try {
    const images = await resolveImages(files, body, existing, baseUrl, locale, uploaded, false);
    const placements = [];
    const created = [];
    if (body.sections !== undefined) {
      placements.push("MAIN");
      created.push(...sectionRows(body.sections, "MAIN"));
    }
    if (body.closingSections !== undefined) {
      placements.push("CLOSING");
      created.push(...sectionRows(body.closingSections, "CLOSING"));
    }
    const row = await prisma.caseStudy.update({
      where: { id },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.imageAlt !== undefined ? { imageAlt: body.imageAlt } : {}),
        ...(body.treatmentHeading !== undefined ? { treatmentHeading: body.treatmentHeading } : {}),
        ...(body.treatmentLead !== undefined ? { treatmentLead: body.treatmentLead || BLANK } : {}),
        ...(body.treatmentItems !== undefined ? { treatmentItems: body.treatmentItems } : {}),
        ...(body.treatmentImageAlt !== undefined ? { treatmentImageAlt: body.treatmentImageAlt } : {}),
        ...images.data,
        ...(placements.length
          ? { sections: { deleteMany: { placement: { in: placements } }, create: created } }
          : {}),
      },
      include: includeSections,
    });
    const removed = [...images.previous];
    if (placements.length) {
      for (const section of existing.sections) {
        if (placements.includes(section.placement) && section.imageUrl) removed.push(section.imageUrl);
      }
    }
    await Promise.all(removed.map((url) => removeStoredImage(url)));
    return present(row);
  } catch (error) {
    await Promise.all(uploaded.map((url) => removeStoredImage(url)));
    throw error;
  }
}

async function deleteCaseStudy(user, id, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const existing = await prisma.caseStudy.findUnique({ where: { id }, include: includeSections });
  if (!existing || existing.doctorId !== doctorId) {
    throw new HttpError(404, text(locale, "Case study not found.", "কেস স্টাডি পাওয়া যায়নি।"));
  }
  await prisma.caseStudy.delete({ where: { id } });
  await removeStoredImage(existing.imageUrl);
  await removeStoredImage(existing.treatmentImageUrl);
  await Promise.all(existing.sections.map((section) => removeStoredImage(section.imageUrl)));
  return { message: text(locale, "Case study deleted.", "কেস স্টাডি মুছে ফেলা হয়েছে।") };
}

module.exports = { listCaseStudies, getCaseStudy, createCaseStudy, updateCaseStudy, deleteCaseStudy };
