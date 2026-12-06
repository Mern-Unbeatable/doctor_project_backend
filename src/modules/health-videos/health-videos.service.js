const { prisma } = require("../../shared/lib/prisma");
const { HttpError } = require("../../shared/http/errors");
const { ownImageUrl, removeStoredImage, saveImage } = require("../../shared/uploads");
const { youtubeId } = require("./health-videos.validation");

function text(locale, en, bn) {
  return locale === "bn" ? bn : en;
}

function hasBangla(row) {
  return [row.title, row.imageAlt].some((value) => value && typeof value.bn === "string" && value.bn.trim());
}

function present(row) {
  const id = youtubeId(row.youtubeUrl);
  return {
    id: row.id,
    doctorId: row.doctorId,
    title: row.title,
    youtubeUrl: row.youtubeUrl,
    youtubeId: id,
    embedUrl: id ? `https://www.youtube.com/embed/${id}` : null,
    imageUrl: row.imageUrl,
    imageAlt: row.imageAlt,
    hasBangla: hasBangla(row),
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function searchWhere(search) {
  if (!search) return {};
  const match = { string_contains: search, mode: "insensitive" };
  return {
    OR: [{ title: { path: ["en"], ...match } }, { title: { path: ["bn"], ...match } }],
  };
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
    throw new HttpError(403, text(locale, "You cannot change health videos.", "আপনি স্বাস্থ্য ভিডিও বদলাতে পারবেন না।"));
  }
  return doctorId;
}

async function storedImage(file, existingUrl, bodyUrl, baseUrl, locale, uploaded) {
  if (file) {
    const url = await saveImage(file, "health-videos", baseUrl);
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

async function listVideos(query) {
  const where = searchWhere(query.search);
  const total = await prisma.healthVideo.count({ where });
  const rows = await prisma.healthVideo.findMany({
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

async function getVideo(id, locale) {
  const row = await prisma.healthVideo.findUnique({ where: { id } });
  if (!row) throw new HttpError(404, text(locale, "Health video not found.", "স্বাস্থ্য ভিডিও পাওয়া যায়নি।"));
  return present(row);
}

async function createVideo(user, body, file, baseUrl, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const uploaded = [];
  try {
    const image = await storedImage(file, null, undefined, baseUrl, locale, uploaded);
    const row = await prisma.healthVideo.create({
      data: {
        doctorId,
        title: body.title,
        youtubeUrl: body.youtubeUrl,
        imageUrl: image.url,
        imageAlt: body.imageAlt || null,
        sortOrder:
          ((await prisma.healthVideo.findFirst({
            where: { doctorId },
            orderBy: { sortOrder: "desc" },
            select: { sortOrder: true },
          }))?.sortOrder ?? -1) + 1,
      },
    });
    return present(row);
  } catch (error) {
    await Promise.all(uploaded.map((url) => removeStoredImage(url)));
    throw error;
  }
}

async function updateVideo(user, id, body, file, baseUrl, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const existing = await prisma.healthVideo.findUnique({ where: { id } });
  if (!existing || existing.doctorId !== doctorId) {
    throw new HttpError(404, text(locale, "Health video not found.", "স্বাস্থ্য ভিডিও পাওয়া যায়নি।"));
  }
  const uploaded = [];
  try {
    const image = await storedImage(file, existing.imageUrl, body.imageUrl, baseUrl, locale, uploaded);
    const row = await prisma.healthVideo.update({
      where: { id },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.youtubeUrl !== undefined ? { youtubeUrl: body.youtubeUrl } : {}),
        ...(body.imageAlt !== undefined ? { imageAlt: body.imageAlt } : {}),
        imageUrl: image.url,
      },
    });
    if (image.previous) await removeStoredImage(image.previous);
    return present(row);
  } catch (error) {
    await Promise.all(uploaded.map((url) => removeStoredImage(url)));
    throw error;
  }
}

async function deleteVideo(user, id, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const existing = await prisma.healthVideo.findUnique({ where: { id } });
  if (!existing || existing.doctorId !== doctorId) {
    throw new HttpError(404, text(locale, "Health video not found.", "স্বাস্থ্য ভিডিও পাওয়া যায়নি।"));
  }
  await prisma.healthVideo.delete({ where: { id } });
  await removeStoredImage(existing.imageUrl);
  return { message: text(locale, "Health video deleted.", "স্বাস্থ্য ভিডিও মুছে ফেলা হয়েছে।") };
}

async function moveVideo(user, id, direction, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const rows = await prisma.healthVideo.findMany({
    where: { doctorId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  const index = rows.findIndex((row) => row.id === id);
  if (index < 0) throw new HttpError(404, text(locale, "Health video not found.", "স্বাস্থ্য ভিডিও পাওয়া যায়নি।"));

  const needsOrder = rows.some((row, position) => row.sortOrder !== position);
  if (needsOrder) {
    await prisma.$transaction(
      rows.map((row, position) => prisma.healthVideo.update({ where: { id: row.id }, data: { sortOrder: position } })),
    );
    rows.forEach((row, position) => {
      row.sortOrder = position;
    });
  }

  const swapIndex = direction === "up" ? index - 1 : index + 1;
  if (swapIndex < 0 || swapIndex >= rows.length) return present(rows[index]);

  const current = rows[index];
  const neighbor = rows[swapIndex];
  await prisma.$transaction([
    prisma.healthVideo.update({ where: { id: current.id }, data: { sortOrder: neighbor.sortOrder } }),
    prisma.healthVideo.update({ where: { id: neighbor.id }, data: { sortOrder: current.sortOrder } }),
  ]);
  return present({ ...current, sortOrder: neighbor.sortOrder });
}

module.exports = { listVideos, getVideo, createVideo, updateVideo, deleteVideo, moveVideo };
