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
const BLANK = { en: "", bn: "" };

const IMAGES = [
  { file: "image", urlKey: "imageUrl", column: "heroImageUrl", required: true },
  { file: "educationImage", urlKey: "educationImageUrl", column: "educationImageUrl", required: true },
  { file: "expertiseImage", urlKey: "expertiseImageUrl", column: "expertiseImageUrl", required: true },
  { file: "onlineImage", urlKey: "onlineImageUrl", column: "extraImageUrl", required: false },
];

const ALTS = [
  ["imageAlt", "heroImageAlt"],
  ["educationImageAlt", "educationImageAlt"],
  ["expertiseImageAlt", "expertiseImageAlt"],
  ["onlineImageAlt", "extraImageAlt"],
];

const TEXTS = [
  ["pageTitle", "pageTitle"],
  ["educationHeading", "educationHeading"],
  ["educationIntro", "educationIntro"],
  ["expertiseHeading", "expertiseHeading"],
  ["expertiseIntro", "expertiseIntro"],
  ["whyHeading", "whyHeading"],
  ["treatmentHeading", "treatmentHeading"],
  ["treatmentBody", "treatmentBody"],
  ["placesHeading", "extraHeading"],
  ["placesIntro", "extraBody"],
  ["onlineCardTitle", "onlineCardTitle"],
  ["onlineCardLine", "onlineCardLine"],
];

const includeCards = { whyCards: { orderBy: { sortOrder: "asc" } } };

function text(locale, en, bn) {
  return locale === "bn" ? bn : en;
}

function clockText(value) {
  if (!value) return "";
  const [hourText, minute] = value.split(":");
  const hour = Number(hourText);
  const suffix = hour >= 12 ? "PM" : "AM";
  const twelve = hour % 12 || 12;
  return `${String(twelve).padStart(2, "0")}:${minute} ${suffix}`;
}

function hasBanglaValue(value) {
  return Boolean(value && typeof value.bn === "string" && value.bn.trim());
}

function hasBangla(page) {
  const values = [
    page.pageTitle,
    page.firstParagraph,
    page.secondParagraph,
    page.heroImageAlt,
    page.educationHeading,
    page.educationIntro,
    page.educationImageAlt,
    page.expertiseHeading,
    page.expertiseIntro,
    page.expertiseImageAlt,
    page.whyHeading,
    page.treatmentHeading,
    page.treatmentBody,
    page.extraHeading,
    page.extraBody,
    page.extraImageAlt,
    page.onlineCardTitle,
    page.onlineCardLine,
  ];
  for (const list of [page.qualifications, page.expertiseItems]) {
    if (Array.isArray(list)) values.push(...list);
  }
  for (const card of page.whyCards || []) values.push(card.title, card.text);
  return values.some(hasBanglaValue);
}

function joined(first, second) {
  function side(key) {
    return [first && first[key], second && second[key]].filter((part) => part && String(part).trim()).join("\n\n");
  }
  return { en: side("en"), bn: side("bn") };
}

function splitIntroduction(value) {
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
    firstParagraph: { en: en.first, bn: bn.first },
    secondParagraph: { en: en.rest, bn: bn.rest },
  };
}

function cardRows(cards) {
  return cards.map((card, sortOrder) => ({
    icon: card.icon,
    title: card.title,
    text: card.text,
    sortOrder,
  }));
}

function presentChamber(row) {
  const openDays = DAY_ORDER.filter((day) => row.openDays.includes(day));
  return {
    id: row.id,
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
    sortOrder: row.sortOrder,
  };
}

function presentOnline(settings) {
  if (!settings) {
    return {
      feeText: "",
      openDays: [],
      opensAt: "",
      closesAt: "",
      opensAtText: "",
      closesAtText: "",
    };
  }
  return {
    feeText: settings.onlineFeeText,
    openDays: DAY_ORDER.filter((day) => settings.onlineOpenDays.includes(day)),
    opensAt: settings.onlineOpensAt,
    closesAt: settings.onlineClosesAt,
    opensAtText: clockText(settings.onlineOpensAt),
    closesAtText: clockText(settings.onlineClosesAt),
  };
}

function present(page, visit) {
  return {
    id: page ? page.id : null,
    doctorId: page ? page.doctorId : visit.doctorId,
    pageTitle: page ? page.pageTitle : BLANK,
    introduction: page ? joined(page.firstParagraph, page.secondParagraph) : BLANK,
    imageUrl: page ? page.heroImageUrl : null,
    imageAlt: page ? page.heroImageAlt : null,
    educationHeading: page ? page.educationHeading : BLANK,
    educationIntro: page ? page.educationIntro : BLANK,
    qualifications: page ? page.qualifications || [] : [],
    educationImageUrl: page ? page.educationImageUrl : null,
    educationImageAlt: page ? page.educationImageAlt : null,
    expertiseHeading: page ? page.expertiseHeading : BLANK,
    expertiseIntro: page ? page.expertiseIntro : BLANK,
    expertiseItems: page ? page.expertiseItems || [] : [],
    expertiseImageUrl: page ? page.expertiseImageUrl : null,
    expertiseImageAlt: page ? page.expertiseImageAlt : null,
    whyHeading: page ? page.whyHeading : BLANK,
    whyCards: page
      ? page.whyCards.map((card) => ({
          id: card.id,
          icon: card.icon,
          title: card.title,
          text: card.text,
          sortOrder: card.sortOrder,
        }))
      : [],
    treatmentHeading: page ? page.treatmentHeading : BLANK,
    treatmentBody: page ? page.treatmentBody : BLANK,
    placesHeading: page ? page.extraHeading : BLANK,
    placesIntro: page ? page.extraBody : null,
    onlineCardTitle: page ? page.onlineCardTitle : BLANK,
    onlineCardLine: page ? page.onlineCardLine : null,
    onlineImageUrl: page ? page.extraImageUrl : null,
    onlineImageAlt: page ? page.extraImageAlt : null,
    chambers: visit.chambers,
    onlineVisit: visit.onlineVisit,
    hasBangla: page ? hasBangla(page) : false,
    createdAt: page ? page.createdAt : null,
    updatedAt: page ? page.updatedAt : null,
  };
}

async function editorDoctorId(user) {
  if (!user) return null;
  if (user.role === "DOCTOR" && user.doctorProfile) return user.id;
  if (user.role === "COMPOUNDER" && user.compounderProfile) {
    const grant = await prisma.compounderPermission.findUnique({
      where: { compounderId_area: { compounderId: user.id, area: "ABOUT" } },
    });
    if (grant && grant.allowed) return user.compounderProfile.doctorId;
  }
  return null;
}

async function publicDoctorId() {
  const doctor = await prisma.doctorProfile.findFirst({
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  return doctor ? doctor.id : null;
}

async function assertCanEdit(user, locale) {
  const doctorId = await editorDoctorId(user);
  if (!doctorId) {
    throw new HttpError(403, text(locale, "You cannot change the about page.", "আপনি পরিচিতি পাতা বদলাতে পারবেন না।"));
  }
  return doctorId;
}

async function visitContext(doctorId) {
  const [chambers, settings] = await Promise.all([
    prisma.chamber.findMany({
      where: { doctorId },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    }),
    prisma.clinicSettings.findUnique({ where: { doctorId } }),
  ]);
  return {
    doctorId,
    chambers: chambers.map(presentChamber),
    onlineVisit: presentOnline(settings),
  };
}

async function resolveImages(files, body, existing, baseUrl, locale, uploaded, creating) {
  const data = {};
  const previous = [];
  for (const slot of IMAGES) {
    const file = files[slot.file];
    const bodyUrl = body[slot.urlKey];
    const current = existing ? existing[slot.column] : null;
    if (file) {
      const url = await saveImage(file, "about", baseUrl);
      uploaded.push(url);
      data[slot.column] = url;
      if (current && current !== url) previous.push(current);
      continue;
    }
    if (creating && slot.required) {
      throw new HttpError(400, text(locale, `${slot.file} is not valid.`, `${slot.file} সঠিক নয়।`));
    }
    if (bodyUrl === undefined) {
      if (creating) data[slot.column] = null;
      continue;
    }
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

function textData(body, creating) {
  const data = {};
  for (const [key, column] of TEXTS) {
    if (body[key] === undefined) continue;
    data[column] = column === "extraBody" && !body[key] ? BLANK : body[key];
  }
  if (creating && data.extraBody === undefined) data.extraBody = BLANK;
  if (body.introduction !== undefined) Object.assign(data, splitIntroduction(body.introduction));
  for (const [key, column] of ALTS) {
    if (body[key] !== undefined) data[column] = body[key];
  }
  if (body.qualifications !== undefined) data.qualifications = body.qualifications;
  if (body.expertiseItems !== undefined) data.expertiseItems = body.expertiseItems;
  return data;
}

async function getAbout(user, locale) {
  const doctorId = (await editorDoctorId(user)) || (await publicDoctorId());
  if (!doctorId) throw new HttpError(404, text(locale, "About page not found.", "পরিচিতি পাতা পাওয়া যায়নি।"));
  const [page, visit] = await Promise.all([
    prisma.aboutPage.findUnique({ where: { doctorId }, include: includeCards }),
    visitContext(doctorId),
  ]);
  return present(page, visit);
}

async function createAbout(user, body, files, baseUrl, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const existing = await prisma.aboutPage.findUnique({ where: { doctorId }, select: { id: true } });
  if (existing) {
    throw new HttpError(409, text(locale, "About page already exists.", "পরিচিতি পাতা আগে থেকে আছে।"));
  }
  const uploaded = [];
  try {
    const images = await resolveImages(files, body, null, baseUrl, locale, uploaded, true);
    const page = await prisma.aboutPage.create({
      data: {
        doctorId,
        ...textData(body, true),
        ...images.data,
        whyCards: { create: cardRows(body.whyCards) },
      },
      include: includeCards,
    });
    return present(page, await visitContext(doctorId));
  } catch (error) {
    await Promise.all(uploaded.map((url) => removeStoredImage(url)));
    throw error;
  }
}

async function updateAbout(user, body, files, baseUrl, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const existing = await prisma.aboutPage.findUnique({ where: { doctorId }, include: includeCards });
  if (!existing) throw new HttpError(404, text(locale, "About page not found.", "পরিচিতি পাতা পাওয়া যায়নি।"));
  const uploaded = [];
  try {
    const images = await resolveImages(files, body, existing, baseUrl, locale, uploaded, false);
    const page = await prisma.aboutPage.update({
      where: { id: existing.id },
      data: {
        ...textData(body, false),
        ...images.data,
        ...(body.whyCards !== undefined
          ? { whyCards: { deleteMany: {}, create: cardRows(body.whyCards) } }
          : {}),
      },
      include: includeCards,
    });
    await Promise.all(images.previous.map((url) => removeStoredImage(url)));
    return present(page, await visitContext(doctorId));
  } catch (error) {
    await Promise.all(uploaded.map((url) => removeStoredImage(url)));
    throw error;
  }
}

module.exports = { getAbout, createAbout, updateAbout };
