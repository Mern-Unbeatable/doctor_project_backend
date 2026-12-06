const { prisma } = require("../../shared/lib/prisma");
const { HttpError } = require("../../shared/http/errors");
const { ownImageUrl, removeStoredImage, saveImage } = require("../../shared/uploads");

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const includeSections = { sections: { orderBy: { sortOrder: "asc" } } };

function text(locale, en, bn) {
  return locale === "bn" ? bn : en;
}

function hasBanglaValue(value) {
  return Boolean(value && typeof value.bn === "string" && value.bn.trim());
}

function hasBangla(post) {
  const values = [post.titleBold, post.titleLight, post.imageAlt, post.introduction];
  for (const section of post.sections || []) {
    values.push(section.heading, section.body, section.closingText);
    if (Array.isArray(section.items)) values.push(...section.items);
  }
  return values.some(hasBanglaValue);
}

function isoDate(value) {
  const date = new Date(value);
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${date.getUTCFullYear()}-${month}-${day}`;
}

function dateText(value) {
  const [year, month, day] = isoDate(value).split("-");
  return `${MONTH_NAMES[Number(month) - 1]} ${Number(day)}, ${year}`;
}

function joinedTitle(bold, light) {
  function side(key) {
    const first = (bold && bold[key]) || "";
    const second = (light && light[key] && String(light[key]).trim()) || "";
    return second ? `${first}\n${second}` : first;
  }
  return { en: side("en"), bn: side("bn") };
}

function splitTitle(value) {
  function parts(input) {
    const raw = String(input || "");
    const index = raw.indexOf("\n");
    if (index === -1) return { bold: raw.trim(), light: "" };
    return { bold: raw.slice(0, index).trim(), light: raw.slice(index + 1).trim() };
  }
  const en = parts(value.en);
  const bn = parts(value.bn);
  return {
    titleBold: { en: en.bold, bn: bn.bold },
    titleLight: en.light || bn.light ? { en: en.light, bn: bn.light } : null,
  };
}

function groups(sections) {
  const textSections = [];
  const imageSections = [];
  const listSections = [];
  let textCount = 0;
  for (const section of sections || []) {
    if (section.kind === "TEXT") {
      textCount += 1;
      textSections.push({
        id: section.id,
        heading: section.heading,
        body: section.body,
        sortOrder: section.sortOrder,
      });
      continue;
    }
    const row = {
      id: section.id,
      after: Math.max(textCount, 1),
      heading: section.heading,
      body: section.body,
      items: section.items || [],
      closingText: section.closingText,
      sortOrder: section.sortOrder,
    };
    if (section.kind === "IMAGE_LIST") {
      imageSections.push({ ...row, imageUrl: section.imageUrl, imageSide: section.imageSide });
    } else {
      listSections.push(row);
    }
  }
  return { textSections, imageSections, listSections };
}

function present(post, summary) {
  const publishedOn = isoDate(post.publishedOn);
  const card = {
    id: post.id,
    doctorId: post.doctorId,
    slug: post.slug,
    title: joinedTitle(post.titleBold, post.titleLight),
    publishedOn,
    publishedOnText: dateText(post.publishedOn),
    imageUrl: post.imageUrl,
    imageAlt: post.imageAlt,
    hasBangla: hasBangla(post),
    createdAt: post.createdAt,
    updatedAt: post.updatedAt,
  };
  if (summary) return card;
  return {
    ...card,
    introduction: post.introduction,
    ...groups(post.sections),
    sections: (post.sections || []).map((section) => ({
      id: section.id,
      kind: section.kind,
      sortOrder: section.sortOrder,
      heading: section.heading,
      body: section.body,
      ...(section.kind === "TEXT"
        ? {}
        : {
            items: section.items || [],
            closingText: section.closingText,
          }),
      ...(section.kind === "IMAGE_LIST" ? { imageUrl: section.imageUrl, imageSide: section.imageSide } : {}),
    })),
  };
}

function searchWhere(search) {
  if (!search) return {};
  const match = { string_contains: search, mode: "insensitive" };
  return {
    OR: [
      { titleBold: { path: ["en"], ...match } },
      { titleBold: { path: ["bn"], ...match } },
      { titleLight: { path: ["en"], ...match } },
      { titleLight: { path: ["bn"], ...match } },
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
  return slug || "post";
}

async function uniqueSlug(doctorId, title) {
  const base = slugify(title.en || title.bn);
  let slug = base;
  let count = 2;
  while (await prisma.blogPost.findFirst({ where: { doctorId, slug }, select: { id: true } })) {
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
    throw new HttpError(403, text(locale, "You cannot change blog posts.", "আপনি ব্লগ বদলাতে পারবেন না।"));
  }
  return doctorId;
}

function arrange(body) {
  const texts = body.textSections || [];
  const images = body.imageSections || [];
  const lists = body.listSections || [];
  const rows = [];
  const placed = new Set();
  function pushMatching(after) {
    images.forEach((section, index) => {
      if (section.after !== after || placed.has(`image-${index}`)) return;
      placed.add(`image-${index}`);
      rows.push({ kind: "IMAGE_LIST", ...section });
    });
    lists.forEach((section, index) => {
      if (section.after !== after || placed.has(`list-${index}`)) return;
      placed.add(`list-${index}`);
      rows.push({ kind: "LIST", ...section });
    });
  }
  texts.forEach((section, index) => {
    rows.push({ kind: "TEXT", heading: section.heading, body: section.body });
    pushMatching(index + 1);
  });
  pushMatching(null);
  images.forEach((section, index) => {
    if (!placed.has(`image-${index}`)) rows.push({ kind: "IMAGE_LIST", ...section });
  });
  lists.forEach((section, index) => {
    if (!placed.has(`list-${index}`)) rows.push({ kind: "LIST", ...section });
  });
  return rows;
}

function sectionRows(rows) {
  return rows.map((section, sortOrder) => ({
    kind: section.kind,
    sortOrder,
    heading: section.heading,
    body: section.body || null,
    items: section.kind === "TEXT" ? null : section.items || [],
    imageUrl: section.kind === "IMAGE_LIST" ? section.imageUrl || null : null,
    closingText: section.kind === "TEXT" ? null : section.closingText || null,
    imageSide: section.kind === "IMAGE_LIST" ? section.imageSide || "RIGHT" : null,
  }));
}

function sectionImageError(locale) {
  return new HttpError(400, text(locale, "sectionImage is not valid.", "sectionImage সঠিক নয়।"));
}

async function withSectionImages(imageSections, files, baseUrl, locale, uploaded) {
  const images = files || [];
  if (images.length !== imageSections.length) throw sectionImageError(locale);
  const next = [];
  for (let index = 0; index < imageSections.length; index += 1) {
    const imageUrl = await saveImage(images[index], "blog", baseUrl);
    uploaded.push(imageUrl);
    next.push({ ...imageSections[index], imageUrl });
  }
  return next;
}

async function storedImage(file, existingUrl, bodyUrl, baseUrl, locale, uploaded) {
  if (file) {
    const url = await saveImage(file, "blog", baseUrl);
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

async function listPosts(query) {
  const where = searchWhere(query.search);
  const total = await prisma.blogPost.count({ where });
  const rows = await prisma.blogPost.findMany({
    where,
    orderBy: [{ publishedOn: "desc" }, { createdAt: "desc" }],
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

async function getPost(key, locale) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const post = uuid.test(key)
    ? await prisma.blogPost.findUnique({ where: { id: key }, include: includeSections })
    : await prisma.blogPost.findFirst({ where: { slug: key }, include: includeSections });
  if (!post) throw new HttpError(404, text(locale, "Blog post not found.", "ব্লগ পাওয়া যায়নি।"));
  return present(post);
}

async function createPost(user, body, files, baseUrl, locale) {
  const doctorId = await assertCanEdit(user, locale);
  if (!files.image) throw new HttpError(400, text(locale, "image is not valid.", "image সঠিক নয়।"));
  const uploaded = [];
  try {
    const image = await storedImage(files.image, null, undefined, baseUrl, locale, uploaded);
    const imageSections = await withSectionImages(body.imageSections, files.sectionImages, baseUrl, locale, uploaded);
    const titles = splitTitle(body.title);
    const post = await prisma.blogPost.create({
      data: {
        doctorId,
        slug: await uniqueSlug(doctorId, titles.titleBold.en ? titles.titleBold : body.title),
        titleBold: titles.titleBold,
        titleLight: titles.titleLight,
        publishedOn: new Date(`${body.publishedOn}T00:00:00.000Z`),
        imageUrl: image.url,
        imageAlt: body.imageAlt || null,
        introduction: body.introduction,
        sections: {
          create: sectionRows(arrange({ ...body, imageSections })),
        },
      },
      include: includeSections,
    });
    return present(post);
  } catch (error) {
    await Promise.all(uploaded.map((url) => removeStoredImage(url)));
    throw error;
  }
}

async function updatePost(user, id, body, files, baseUrl, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const existing = await prisma.blogPost.findUnique({ where: { id }, include: includeSections });
  if (!existing || existing.doctorId !== doctorId) {
    throw new HttpError(404, text(locale, "Blog post not found.", "ব্লগ পাওয়া যায়নি।"));
  }
  const replacing =
    body.textSections !== undefined || body.imageSections !== undefined || body.listSections !== undefined;
  const uploaded = [];
  try {
    const image = await storedImage(files.image, existing.imageUrl, body.imageUrl, baseUrl, locale, uploaded);
    let sections;
    if (replacing) {
      const imageSections = await withSectionImages(
        body.imageSections || [],
        files.sectionImages,
        baseUrl,
        locale,
        uploaded,
      );
      sections = sectionRows(
        arrange({
          textSections: body.textSections || [],
          imageSections,
          listSections: body.listSections || [],
        }),
      );
    } else if (files.sectionImages.length) {
      await replaceSectionImages(existing.sections, files.sectionImages, baseUrl, locale, uploaded);
    }
    const titles = body.title ? splitTitle(body.title) : null;
    const post = await prisma.blogPost.update({
      where: { id },
      data: {
        ...(titles ? { titleBold: titles.titleBold, titleLight: titles.titleLight } : {}),
        ...(body.publishedOn ? { publishedOn: new Date(`${body.publishedOn}T00:00:00.000Z`) } : {}),
        imageUrl: image.url,
        ...(body.imageAlt !== undefined ? { imageAlt: body.imageAlt } : {}),
        ...(body.introduction !== undefined ? { introduction: body.introduction } : {}),
        ...(sections ? { sections: { deleteMany: {}, create: sections } } : {}),
      },
      include: includeSections,
    });
    const removed = [];
    if (image.previous) removed.push(image.previous);
    if (sections) {
      for (const section of existing.sections) {
        if (section.imageUrl) removed.push(section.imageUrl);
      }
    }
    await Promise.all(removed.map((url) => removeStoredImage(url)));
    return present(post);
  } catch (error) {
    await Promise.all(uploaded.map((url) => removeStoredImage(url)));
    throw error;
  }
}

async function replaceSectionImages(sections, files, baseUrl, locale, uploaded) {
  const imageSections = sections.filter((section) => section.kind === "IMAGE_LIST");
  if (files.length !== imageSections.length) throw sectionImageError(locale);
  for (let index = 0; index < imageSections.length; index += 1) {
    const imageUrl = await saveImage(files[index], "blog", baseUrl);
    uploaded.push(imageUrl);
    const previous = imageSections[index].imageUrl;
    await prisma.blogSection.update({ where: { id: imageSections[index].id }, data: { imageUrl } });
    if (previous) await removeStoredImage(previous);
  }
}

async function deletePost(user, id, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const existing = await prisma.blogPost.findUnique({ where: { id }, include: includeSections });
  if (!existing || existing.doctorId !== doctorId) {
    throw new HttpError(404, text(locale, "Blog post not found.", "ব্লগ পাওয়া যায়নি।"));
  }
  await prisma.blogPost.delete({ where: { id } });
  await removeStoredImage(existing.imageUrl);
  await Promise.all(existing.sections.map((section) => removeStoredImage(section.imageUrl)));
  return { message: text(locale, "Blog post deleted.", "ব্লগ মুছে ফেলা হয়েছে।") };
}

module.exports = { listPosts, getPost, createPost, updatePost, deletePost };
