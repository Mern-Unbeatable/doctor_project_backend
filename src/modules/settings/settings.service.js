const { prisma } = require("../../shared/lib/prisma");
const { HttpError } = require("../../shared/http/errors");

const settingsInclude = {
  addresses: { orderBy: { sortOrder: "asc" } },
  openingHours: { orderBy: { sortOrder: "asc" } },
  appointmentTimings: { orderBy: { sortOrder: "asc" } },
  socialLinks: { orderBy: { sortOrder: "asc" } },
};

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

function hasBangla(row) {
  const values = [
    ...row.addresses.map((item) => item.line),
    ...row.openingHours.flatMap((item) => [item.daysLabel, item.hoursLabel]),
    ...row.appointmentTimings.flatMap((item) => [item.daysLabel, item.placeLabel, item.timingLabel]),
    ...row.socialLinks.map((item) => item.label),
  ];
  return values.some((value) => value && typeof value.bn === "string" && value.bn.trim());
}

function emptySettings(doctorId) {
  return {
    id: null,
    doctorId,
    clinicEmail: "",
    clinicPhone: "",
    addresses: [],
    openingHours: [],
    onlineFeeText: "",
    onlineOpenDays: [],
    onlineOpensAt: "",
    onlineClosesAt: "",
    onlineOpensAtText: "",
    onlineClosesAtText: "",
    appointmentTimings: [],
    socialLinks: [],
    hasBangla: false,
  };
}

function present(row) {
  return {
    id: row.id,
    doctorId: row.doctorId,
    clinicEmail: row.clinicEmail,
    clinicPhone: row.clinicPhone,
    addresses: row.addresses.map((item) => ({
      id: item.id,
      line: item.line,
      sortOrder: item.sortOrder,
    })),
    openingHours: row.openingHours.map((item) => ({
      id: item.id,
      daysLabel: item.daysLabel,
      hoursLabel: item.hoursLabel,
      sortOrder: item.sortOrder,
    })),
    onlineFeeText: row.onlineFeeText,
    onlineOpenDays: row.onlineOpenDays,
    onlineOpensAt: row.onlineOpensAt,
    onlineClosesAt: row.onlineClosesAt,
    onlineOpensAtText: clockText(row.onlineOpensAt),
    onlineClosesAtText: clockText(row.onlineClosesAt),
    appointmentTimings: row.appointmentTimings.map((item) => ({
      id: item.id,
      daysLabel: item.daysLabel,
      placeLabel: item.placeLabel,
      timingLabel: item.timingLabel,
      sortOrder: item.sortOrder,
    })),
    socialLinks: row.socialLinks.map((item) => ({
      id: item.id,
      placement: item.placement,
      network: item.network,
      label: item.label,
      url: item.url,
      sortOrder: item.sortOrder,
    })),
    hasBangla: hasBangla(row),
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
          area: "CLINIC_SETTINGS",
        },
      },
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
    throw new HttpError(
      403,
      text(locale, "You cannot change clinic settings.", "আপনি ক্লিনিক সেটিংস বদলাতে পারবেন না।"),
    );
  }
  return doctorId;
}

function rows(items, mapItem) {
  return items.map((item, sortOrder) => mapItem(item, sortOrder));
}

function nestedRows(body) {
  return {
    addresses: rows(body.addresses, (item, sortOrder) => ({ line: item.line, sortOrder })),
    openingHours: rows(body.openingHours, (item, sortOrder) => ({
      daysLabel: item.daysLabel,
      hoursLabel: item.hoursLabel,
      sortOrder,
    })),
    appointmentTimings: rows(body.appointmentTimings, (item, sortOrder) => ({
      daysLabel: item.daysLabel,
      placeLabel: item.placeLabel,
      timingLabel: item.timingLabel,
      sortOrder,
    })),
    socialLinks: rows(body.socialLinks, (item, sortOrder) => ({
      placement: item.placement,
      network: item.network,
      label: item.label,
      url: item.url,
      sortOrder,
    })),
  };
}

function scalarData(body) {
  return {
    clinicEmail: body.clinicEmail,
    clinicPhone: body.clinicPhone,
    onlineFeeText: body.onlineFeeText,
    onlineOpenDays: body.onlineOpenDays,
    onlineOpensAt: body.onlineOpensAt,
    onlineClosesAt: body.onlineClosesAt,
  };
}

function definedScalars(body) {
  const data = {};
  for (const key of ["clinicEmail", "clinicPhone", "onlineFeeText", "onlineOpenDays", "onlineOpensAt", "onlineClosesAt"]) {
    if (body[key] !== undefined) data[key] = body[key];
  }
  return data;
}

function listUpdates(body) {
  const data = {};
  if (body.addresses !== undefined) {
    data.addresses = {
      deleteMany: {},
      create: rows(body.addresses, (item, sortOrder) => ({ line: item.line, sortOrder })),
    };
  }
  if (body.openingHours !== undefined) {
    data.openingHours = {
      deleteMany: {},
      create: rows(body.openingHours, (item, sortOrder) => ({
        daysLabel: item.daysLabel,
        hoursLabel: item.hoursLabel,
        sortOrder,
      })),
    };
  }
  if (body.appointmentTimings !== undefined) {
    data.appointmentTimings = {
      deleteMany: {},
      create: rows(body.appointmentTimings, (item, sortOrder) => ({
        daysLabel: item.daysLabel,
        placeLabel: item.placeLabel,
        timingLabel: item.timingLabel,
        sortOrder,
      })),
    };
  }
  if (body.socialLinks !== undefined) {
    data.socialLinks = {
      deleteMany: {},
      create: rows(body.socialLinks, (item, sortOrder) => ({
        placement: item.placement,
        network: item.network,
        label: item.label,
        url: item.url,
        sortOrder,
      })),
    };
  }
  return data;
}

function assertTimes(opens, closes, locale) {
  if ((opens && !closes) || (!opens && closes) || (opens && closes && closes <= opens)) {
    throw new HttpError(400, text(locale, "onlineClosesAt is not valid.", "onlineClosesAt সঠিক নয়।"));
  }
}

async function getSettings(user, locale) {
  const doctorId = (await editorDoctorId(user)) || (await publicDoctorId());
  if (!doctorId) {
    throw new HttpError(404, text(locale, "Clinic settings not found.", "ক্লিনিক সেটিংস পাওয়া যায়নি।"));
  }
  const settings = await prisma.clinicSettings.findUnique({
    where: { doctorId },
    include: settingsInclude,
  });
  return settings ? present(settings) : emptySettings(doctorId);
}

async function createSettings(user, body, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const existing = await prisma.clinicSettings.findUnique({ where: { doctorId } });
  if (existing) {
    throw new HttpError(409, text(locale, "Clinic settings already exist.", "ক্লিনিক সেটিংস আগে থেকে আছে।"));
  }
  const nested = nestedRows(body);
  const saved = await prisma.clinicSettings.create({
    data: {
      doctorId,
      ...scalarData(body),
      addresses: { create: nested.addresses },
      openingHours: { create: nested.openingHours },
      appointmentTimings: { create: nested.appointmentTimings },
      socialLinks: { create: nested.socialLinks },
    },
    include: settingsInclude,
  });
  return present(saved);
}

async function saveSettings(user, body, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const existing = await prisma.clinicSettings.findUnique({ where: { doctorId } });
  if (!existing) {
    throw new HttpError(404, text(locale, "Clinic settings not found.", "ক্লিনিক সেটিংস পাওয়া যায়নি।"));
  }
  const opens = body.onlineOpensAt !== undefined ? body.onlineOpensAt : existing.onlineOpensAt;
  const closes = body.onlineClosesAt !== undefined ? body.onlineClosesAt : existing.onlineClosesAt;
  assertTimes(opens, closes, locale);
  const saved = await prisma.clinicSettings.update({
    where: { doctorId },
    data: {
      ...definedScalars(body),
      ...listUpdates(body),
    },
    include: settingsInclude,
  });
  return present(saved);
}

module.exports = { getSettings, createSettings, saveSettings };
