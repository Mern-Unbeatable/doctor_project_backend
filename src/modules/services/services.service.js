const { prisma } = require("../../shared/lib/prisma");
const { HttpError } = require("../../shared/http/errors");
const { ownImageUrl, removeStoredImage, saveImage } = require("../../shared/uploads");

function text(locale, en, bn) {
  return locale === "bn" ? bn : en;
}

function hasBanglaValue(value) {
  return Boolean(value && typeof value.bn === "string" && value.bn.trim());
}

function hasBangla(row) {
  const values = [
    row.name,
    row.imageAlt,
    row.introduction,
    row.audienceImageAlt,
    row.consultationApproach,
    row.consultationApproachSecond,
    row.whyHeading,
    row.whyImageAlt,
  ];
  for (const list of [row.includedItems, row.audienceItems, row.whyItems]) {
    if (Array.isArray(list)) values.push(...list);
  }
  return values.some(hasBanglaValue);
}

function joinedApproach(row) {
  return {
    en: [row.consultationApproach && row.consultationApproach.en, row.consultationApproachSecond && row.consultationApproachSecond.en]
      .filter((part) => part && part.trim())
      .join("\n\n"),
    bn: [row.consultationApproach && row.consultationApproach.bn, row.consultationApproachSecond && row.consultationApproachSecond.bn]
      .filter((part) => part && part.trim())
      .join("\n\n"),
  };
}

function present(row, summary) {
  const card = {
    id: row.id,
    doctorId: row.doctorId,
    slug: row.slug,
    name: row.name,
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
    introduction: row.introduction,
    includedItems: row.includedItems,
    audienceItems: row.audienceItems,
    audienceImageUrl: row.audienceImageUrl,
    audienceImageAlt: row.audienceImageAlt,
    consultationApproach: row.consultationApproach,
    consultationApproachSecond: row.consultationApproachSecond,
    consultationApproachFull: joinedApproach(row),
    whyHeading: row.whyHeading,
    whyItems: row.whyItems,
    whyImageUrl: row.whyImageUrl,
    whyImageAlt: row.whyImageAlt,
  };
}

function splitParagraphs(value) {
  function parts(input) {
    const chunks = String(input || "")
      .split(/\n\s*\n/)
      .map((part) => part.trim())
      .filter(Boolean);
    return { first: chunks[0] || "", rest: chunks.slice(1).join("\n\n") };
  }
  const en = parts(value.en);
  const bn = parts(value.bn);
  return {
    consultationApproach: { en: en.first, bn: bn.first },
    consultationApproachSecond: en.rest || bn.rest ? { en: en.rest, bn: bn.rest } : null,
  };
}

function slugify(value) {
  const slug = String(value || "")
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return slug || "service";
}

async function editorDoctorId(user) {
  if (!user) return null;
  if (user.role === "DOCTOR" && user.doctorProfile) return user.id;
  if (user.role === "COMPOUNDER" && user.compounderProfile) {
    const grant = await prisma.compounderPermission.findUnique({
      where: {
        compounderId_area: {
          compounderId: user.id,
          area: "SERVICES",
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
    throw new HttpError(403, text(locale, "You cannot change services.", "আপনি সেবা বদলাতে পারবেন না।"));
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
      { slug: { contains: search, mode: "insensitive" } },
    ],
  };
}

async function uniqueSlug(doctorId, name) {
  const base = slugify(name.en || name.bn);
  let slug = base;
  let count = 2;
  while (await prisma.service.findFirst({ where: { doctorId, slug }, select: { id: true } })) {
    slug = `${base}-${count}`;
    count += 1;
  }
  return slug;
}

function requireFile(files, field, locale) {
  if (!files[field]) {
    throw new HttpError(400, text(locale, `${field} is not valid.`, `${field} সঠিক নয়।`));
  }
}

async function storeImage(file, existingUrl, bodyUrl, baseUrl, locale, uploaded) {
  if (file) {
    const url = await saveImage(file, "services", baseUrl);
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

async function listServices(query) {
  const where = searchWhere(query.search);
  const total = await prisma.service.count({ where });
  const rows = await prisma.service.findMany({
    where,
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    skip: (query.page - 1) * query.limit,
    take: query.limit,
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

async function getService(key, locale) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const service = uuid.test(key)
    ? await prisma.service.findUnique({ where: { id: key } })
    : await prisma.service.findFirst({ where: { slug: key } });
  if (!service) throw new HttpError(404, text(locale, "Service not found.", "সেবা পাওয়া যায়নি।"));
  return present(service);
}

async function createService(user, body, files, baseUrl, locale) {
  const doctorId = await assertCanEdit(user, locale);
  requireFile(files, "image", locale);
  requireFile(files, "audienceImage", locale);
  requireFile(files, "whyImage", locale);
  const uploaded = [];
  try {
    const image = await storeImage(files.image, null, undefined, baseUrl, locale, uploaded);
    const audience = await storeImage(files.audienceImage, null, undefined, baseUrl, locale, uploaded);
    const why = await storeImage(files.whyImage, null, undefined, baseUrl, locale, uploaded);
    const approach = splitParagraphs(body.consultationApproach);
    const last = await prisma.service.findFirst({
      where: { doctorId },
      orderBy: { sortOrder: "desc" },
    });
    const service = await prisma.service.create({
      data: {
        doctorId,
        slug: await uniqueSlug(doctorId, body.name),
        name: body.name,
        imageUrl: image.url,
        imageAlt: body.imageAlt || null,
        introduction: body.introduction,
        includedItems: body.includedItems,
        audienceItems: body.audienceItems,
        audienceImageUrl: audience.url,
        audienceImageAlt: body.audienceImageAlt || null,
        consultationApproach: approach.consultationApproach,
        consultationApproachSecond: approach.consultationApproachSecond,
        whyHeading: body.whyHeading,
        whyItems: body.whyItems,
        whyImageUrl: why.url,
        whyImageAlt: body.whyImageAlt || null,
        sortOrder: last ? last.sortOrder + 1 : 0,
      },
    });
    return present(service);
  } catch (error) {
    await Promise.all(uploaded.map((url) => removeStoredImage(url)));
    throw error;
  }
}

async function updateService(user, id, body, files, baseUrl, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const existing = await prisma.service.findUnique({ where: { id } });
  if (!existing || existing.doctorId !== doctorId) {
    throw new HttpError(404, text(locale, "Service not found.", "সেবা পাওয়া যায়নি।"));
  }
  const uploaded = [];
  try {
    const image = await storeImage(files.image, existing.imageUrl, body.imageUrl, baseUrl, locale, uploaded);
    const audience = await storeImage(
      files.audienceImage,
      existing.audienceImageUrl,
      body.audienceImageUrl,
      baseUrl,
      locale,
      uploaded,
    );
    const why = await storeImage(files.whyImage, existing.whyImageUrl, body.whyImageUrl, baseUrl, locale, uploaded);
    const approach = body.consultationApproach ? splitParagraphs(body.consultationApproach) : null;
    const service = await prisma.service.update({
      where: { id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        imageUrl: image.url,
        ...(body.imageAlt !== undefined ? { imageAlt: body.imageAlt } : {}),
        ...(body.introduction !== undefined ? { introduction: body.introduction } : {}),
        ...(body.includedItems !== undefined ? { includedItems: body.includedItems } : {}),
        ...(body.audienceItems !== undefined ? { audienceItems: body.audienceItems } : {}),
        audienceImageUrl: audience.url,
        ...(body.audienceImageAlt !== undefined ? { audienceImageAlt: body.audienceImageAlt } : {}),
        ...(approach
          ? {
              consultationApproach: approach.consultationApproach,
              consultationApproachSecond: approach.consultationApproachSecond,
            }
          : {}),
        ...(body.whyHeading !== undefined ? { whyHeading: body.whyHeading } : {}),
        ...(body.whyItems !== undefined ? { whyItems: body.whyItems } : {}),
        whyImageUrl: why.url,
        ...(body.whyImageAlt !== undefined ? { whyImageAlt: body.whyImageAlt } : {}),
      },
    });
    await removeStoredImage(image.previous);
    await removeStoredImage(audience.previous);
    await removeStoredImage(why.previous);
    return present(service);
  } catch (error) {
    await Promise.all(uploaded.map((url) => removeStoredImage(url)));
    throw error;
  }
}

async function deleteService(user, id, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const existing = await prisma.service.findUnique({ where: { id } });
  if (!existing || existing.doctorId !== doctorId) {
    throw new HttpError(404, text(locale, "Service not found.", "সেবা পাওয়া যায়নি।"));
  }
  await prisma.service.delete({ where: { id } });
  await removeStoredImage(existing.imageUrl);
  await removeStoredImage(existing.audienceImageUrl);
  await removeStoredImage(existing.whyImageUrl);
  return { message: text(locale, "Service deleted.", "সেবা মুছে ফেলা হয়েছে।") };
}

module.exports = {
  listServices,
  getService,
  createService,
  updateService,
  deleteService,
};
