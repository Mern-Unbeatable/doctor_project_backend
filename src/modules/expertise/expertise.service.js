const { prisma } = require("../../shared/lib/prisma");
const { HttpError } = require("../../shared/http/errors");
const { grantedDoctorId } = require("../../shared/constants/permissions");
const { ownImageUrl, removeStoredImage, saveImage } = require("../../shared/uploads");

function text(locale, en, bn) {
  return locale === "bn" ? bn : en;
}

function hasBanglaValue(value) {
  return Boolean(value && typeof value.bn === "string" && value.bn.trim());
}

function hasBangla(area) {
  const values = [area.title, area.imageAlt, area.introduction, area.closingHeading, area.closingText];
  for (const section of area.sections || []) {
    values.push(section.heading, section.body);
    if (Array.isArray(section.items)) values.push(...section.items);
  }
  return values.some(hasBanglaValue);
}

function presentSection(section) {
  const row = {
    id: section.id,
    kind: section.kind,
    sortOrder: section.sortOrder,
    heading: section.heading,
    body: section.body,
  };
  if (section.kind === "IMAGE_LIST") {
    row.items = section.items || [];
    row.imageUrl = section.imageUrl;
  }
  return row;
}

function present(area, summary) {
  const card = {
    id: area.id,
    doctorId: area.doctorId,
    slug: area.slug,
    title: area.title,
    imageUrl: area.imageUrl,
    imageAlt: area.imageAlt,
    hasBangla: hasBangla(area),
    sortOrder: area.sortOrder,
    createdAt: area.createdAt,
    updatedAt: area.updatedAt,
  };
  if (summary) return card;
  return {
    ...card,
    introduction: area.introduction,
    closingHeading: area.closingHeading,
    closingText: area.closingText,
    sections: (area.sections || []).map(presentSection),
  };
}

const includeSections = { sections: { orderBy: { sortOrder: "asc" } } };

async function assertCanEdit(user, locale) {
  const doctorId = await grantedDoctorId(user, "WEBSITE");
  if (!doctorId) {
    throw new HttpError(403, text(locale, "You cannot change expertise.", "আপনি দক্ষতা বদলাতে পারবেন না।"));
  }
  return doctorId;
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
  return slug || "expertise";
}

async function uniqueSlug(doctorId, title) {
  const base = slugify(title.en || title.bn);
  let slug = base;
  let count = 2;
  while (await prisma.expertiseArea.findFirst({ where: { doctorId, slug }, select: { id: true } })) {
    slug = `${base}-${count}`;
    count += 1;
  }
  return slug;
}

function sectionRows(sections) {
  return sections.map((section, sortOrder) => ({
    kind: section.kind,
    sortOrder,
    heading: section.heading,
    body: section.body || null,
    items: section.kind === "IMAGE_LIST" ? section.items || [] : null,
    imageUrl: section.imageUrl || null,
  }));
}

function sectionImageError(locale) {
  return new HttpError(400, text(locale, "sectionImage is not valid.", "sectionImage সঠিক নয়।"));
}

async function withSectionImages(sections, files, baseUrl, locale, uploaded) {
  const images = files || [];
  let cursor = 0;
  const next = [];
  for (const section of sections) {
    if (section.kind !== "IMAGE_LIST") {
      next.push(section);
      continue;
    }
    const file = images[cursor];
    cursor += 1;
    if (!file) throw sectionImageError(locale);
    const imageUrl = await saveImage(file, "expertise", baseUrl);
    uploaded.push(imageUrl);
    next.push({ ...section, imageUrl });
  }
  if (cursor !== images.length) throw sectionImageError(locale);
  return next;
}

async function listExpertise(query) {
  const where = searchWhere(query.search);
  const total = await prisma.expertiseArea.count({ where });
  const rows = await prisma.expertiseArea.findMany({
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

async function getExpertise(key, locale) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const area = uuid.test(key)
    ? await prisma.expertiseArea.findUnique({ where: { id: key }, include: includeSections })
    : await prisma.expertiseArea.findFirst({ where: { slug: key }, include: includeSections });
  if (!area) throw new HttpError(404, text(locale, "Expertise not found.", "দক্ষতা পাওয়া যায়নি।"));
  return present(area);
}

async function storedImage(file, existingUrl, bodyUrl, baseUrl, locale, uploaded) {
  if (file) {
    const url = await saveImage(file, "expertise", baseUrl);
    uploaded.push(url);
    return { url, previous: existingUrl && existingUrl !== url ? existingUrl : null };
  }
  if (bodyUrl === undefined) return { url: existingUrl || null, previous: null };
  if (bodyUrl === null) return { url: null, previous: existingUrl };
  const url = ownImageUrl(bodyUrl, baseUrl);
  if (!url) {
    throw new HttpError(400, text(locale, "Upload the image to this server.", "ছবি এই সার্ভারে আপলোড করতে হবে।"));
  }
  return { url, previous: existingUrl && existingUrl !== url ? existingUrl : null };
}

async function createExpertise(user, body, files, baseUrl, locale) {
  const doctorId = await assertCanEdit(user, locale);
  if (!files.image) throw new HttpError(400, text(locale, "image is not valid.", "image সঠিক নয়।"));
  const uploaded = [];
  try {
    const image = await storedImage(files.image, null, undefined, baseUrl, locale, uploaded);
    const sections = await withSectionImages(body.sections, files.sectionImages, baseUrl, locale, uploaded);
    const area = await prisma.expertiseArea.create({
      data: {
        doctorId,
        slug: await uniqueSlug(doctorId, body.title),
        title: body.title,
        imageUrl: image.url,
        imageAlt: body.imageAlt || null,
        introduction: body.introduction,
        closingHeading: body.closingHeading || null,
        closingText: body.closingText || null,
        sections: { create: sectionRows(sections) },
        sortOrder:
          ((await prisma.expertiseArea.findFirst({
            where: { doctorId },
            orderBy: { sortOrder: "desc" },
            select: { sortOrder: true },
          }))?.sortOrder ?? -1) + 1,
      },
      include: includeSections,
    });
    return present(area);
  } catch (error) {
    await Promise.all(uploaded.map((url) => removeStoredImage(url)));
    throw error;
  }
}

async function updateExpertise(user, id, body, files, baseUrl, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const existing = await prisma.expertiseArea.findUnique({ where: { id }, include: includeSections });
  if (!existing || existing.doctorId !== doctorId) {
    throw new HttpError(404, text(locale, "Expertise not found.", "দক্ষতা পাওয়া যায়নি।"));
  }
  const uploaded = [];
  try {
    const image = await storedImage(files.image, existing.imageUrl, body.imageUrl, baseUrl, locale, uploaded);
    const sections =
      body.sections === undefined
        ? undefined
        : await withSectionImages(body.sections, files.sectionImages, baseUrl, locale, uploaded);
    if (body.sections === undefined && files.sectionImages.length) {
      await replaceSectionImages(existing.sections, files.sectionImages, baseUrl, locale, uploaded);
    }
    const area = await prisma.expertiseArea.update({
      where: { id },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        imageUrl: image.url,
        ...(body.imageAlt !== undefined ? { imageAlt: body.imageAlt } : {}),
        ...(body.introduction !== undefined ? { introduction: body.introduction } : {}),
        ...(body.closingHeading !== undefined ? { closingHeading: body.closingHeading } : {}),
        ...(body.closingText !== undefined ? { closingText: body.closingText } : {}),
        ...(sections !== undefined ? { sections: { deleteMany: {}, create: sectionRows(sections) } } : {}),
      },
      include: includeSections,
    });
    const removed = [];
    if (image.previous) removed.push(image.previous);
    if (sections !== undefined) {
      for (const section of existing.sections) {
        if (section.imageUrl) removed.push(section.imageUrl);
      }
    }
    await Promise.all(removed.map((url) => removeStoredImage(url)));
    return present(area);
  } catch (error) {
    await Promise.all(uploaded.map((url) => removeStoredImage(url)));
    throw error;
  }
}

async function replaceSectionImages(sections, files, baseUrl, locale, uploaded) {
  const imageSections = sections.filter((section) => section.kind === "IMAGE_LIST");
  if (files.length !== imageSections.length) throw sectionImageError(locale);
  for (let index = 0; index < imageSections.length; index += 1) {
    const imageUrl = await saveImage(files[index], "expertise", baseUrl);
    uploaded.push(imageUrl);
    const previous = imageSections[index].imageUrl;
    await prisma.expertiseSection.update({ where: { id: imageSections[index].id }, data: { imageUrl } });
    if (previous) await removeStoredImage(previous);
  }
}

async function deleteExpertise(user, id, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const existing = await prisma.expertiseArea.findUnique({ where: { id }, include: includeSections });
  if (!existing || existing.doctorId !== doctorId) {
    throw new HttpError(404, text(locale, "Expertise not found.", "দক্ষতা পাওয়া যায়নি।"));
  }
  await prisma.expertiseArea.delete({ where: { id } });
  await removeStoredImage(existing.imageUrl);
  await Promise.all(existing.sections.map((section) => removeStoredImage(section.imageUrl)));
  return { message: text(locale, "Expertise deleted.", "দক্ষতা মুছে ফেলা হয়েছে।") };
}

module.exports = {
  listExpertise,
  getExpertise,
  createExpertise,
  updateExpertise,
  deleteExpertise,
};
