const { prisma } = require("../../shared/lib/prisma");
const { patientAppointment } = require("../../shared/notices");
const { HttpError } = require("../../shared/http/errors");
const { normalizePhone } = require("../../shared/phone");

const DAY_ORDER = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const SLOT_MINUTES = 10;

function text(locale, en, bn) {
  return locale === "bn" ? bn : en;
}

function labelOf(value) {
  if (!value) return "";
  const english = value.en && String(value.en).trim();
  if (english) return english;
  return (value.bn && String(value.bn).trim()) || "";
}

function minutes(value) {
  const [hour, minute] = String(value || "").split(":");
  if (!minute) return null;
  return Number(hour) * 60 + Number(minute);
}

function fromMinutes(total) {
  const hour = Math.floor(total / 60);
  const minute = total % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function clockText(value) {
  if (!value) return "";
  const [hourText, minute] = value.split(":");
  const hour = Number(hourText);
  const suffix = hour >= 12 ? "PM" : "AM";
  const twelve = hour % 12 || 12;
  return `${twelve}:${minute} ${suffix}`;
}

function dateText(iso) {
  const date = new Date(`${iso}T00:00:00.000Z`);
  return `${WEEK[date.getUTCDay()]}, ${MONTH[date.getUTCMonth()]} ${date.getUTCDate()}`;
}

function isoDate(value) {
  const date = new Date(value);
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${date.getUTCFullYear()}-${month}-${day}`;
}

function weekday(iso) {
  return DAY_ORDER[new Date(`${iso}T00:00:00.000Z`).getUTCDay()];
}

function buildSlots(opensAt, closesAt) {
  const open = minutes(opensAt);
  const close = minutes(closesAt);
  if (open === null || close === null || close <= open) return [];
  const slots = [];
  for (let cursor = open; cursor + SLOT_MINUTES <= close; cursor += SLOT_MINUTES) {
    const time = fromMinutes(cursor);
    slots.push({
      time,
      timeText: clockText(time),
      serial: slots.length + 1,
    });
  }
  return slots;
}

function serialFor(opensAt, time) {
  const slot = buildSlots(opensAt, "24:00").find((item) => item.time === time);
  if (!slot) return null;
  const close = minutes(opensAt);
  const at = minutes(time);
  if (close === null || at === null || at < close) return null;
  return slot.serial;
}

async function publicDoctorId() {
  const doctor = await prisma.doctorProfile.findFirst({
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  return doctor ? doctor.id : null;
}

async function editorDoctorId(user) {
  if (!user) return null;
  if (user.role === "DOCTOR" && user.doctorProfile) return user.id;
  if (user.role === "COMPOUNDER" && user.compounderProfile) {
    const grant = await prisma.compounderPermission.findUnique({
      where: { compounderId_area: { compounderId: user.id, area: "APPOINTMENTS" } },
    });
    if (grant && grant.allowed) return user.compounderProfile.doctorId;
  }
  return null;
}

async function assertCanEdit(user, locale) {
  const doctorId = await editorDoctorId(user);
  if (!doctorId) {
    throw new HttpError(403, text(locale, "You cannot change appointments.", "আপনি অ্যাপয়েন্টমেন্ট বদলাতে পারবেন না।"));
  }
  return doctorId;
}

async function placeWindow(doctorId, chamberId, locale) {
  if (chamberId) {
    const chamber = await prisma.chamber.findFirst({ where: { id: chamberId, doctorId } });
    if (!chamber) throw new HttpError(400, text(locale, "chamberId is not valid.", "chamberId সঠিক নয়।"));
    return {
      chamber,
      opensAt: chamber.opensAt,
      closesAt: chamber.closesAt,
      openDays: chamber.openDays,
      feeText: chamber.offlineFeeText,
      chamberName: chamber.name,
    };
  }
  const settings = await prisma.clinicSettings.findUnique({ where: { doctorId } });
  return {
    chamber: null,
    opensAt: settings ? settings.onlineOpensAt : "",
    closesAt: settings ? settings.onlineClosesAt : "",
    openDays: settings ? settings.onlineOpenDays : [],
    feeText: settings ? settings.onlineFeeText : "",
    chamberName: null,
  };
}

async function takenTimes(doctorId, iso, exceptId) {
  const rows = await prisma.appointment.findMany({
    where: {
      doctorId,
      appointmentDate: new Date(`${iso}T00:00:00.000Z`),
      status: { not: "CANCELLED" },
      appointmentTime: { not: null },
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { appointmentTime: true },
  });
  return new Set(rows.map((row) => row.appointmentTime));
}

async function serviceSnapshot(doctorId, body, locale) {
  if (body.serviceId) {
    const service = await prisma.service.findFirst({ where: { id: body.serviceId, doctorId } });
    if (!service) throw new HttpError(400, text(locale, "serviceId is not valid.", "serviceId সঠিক নয়।"));
    return { serviceId: service.id, homeServiceId: body.homeServiceId || null, serviceLabel: labelOf(service.name) };
  }
  const home = await prisma.homeService.findFirst({ where: { id: body.homeServiceId, doctorId } });
  if (!home) throw new HttpError(400, text(locale, "homeServiceId is not valid.", "homeServiceId সঠিক নয়।"));
  return { serviceId: null, homeServiceId: home.id, serviceLabel: labelOf(home.title) };
}

function present(row, place) {
  const date = isoDate(row.appointmentDate);
  const serial = row.appointmentTime && place ? serialFor(place.opensAt, row.appointmentTime) : null;
  return {
    id: row.id,
    doctorId: row.doctorId,
    patientId: row.patientId,
    patientName: row.patientName,
    phone: row.phone,
    email: row.email,
    serviceId: row.serviceId,
    homeServiceId: row.homeServiceId,
    serviceLabel: row.serviceLabel,
    chamberId: row.chamberId,
    chamberName: place ? place.chamberName : null,
    appointmentDate: date,
    appointmentDateText: dateText(date),
    appointmentTime: row.appointmentTime,
    appointmentTimeText: clockText(row.appointmentTime),
    serial,
    feeText: place ? place.feeText : "",
    status: row.status,
    source: row.source,
    notes: row.notes,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function slots(query, locale) {
  const doctorId = await publicDoctorId();
  if (!doctorId) throw new HttpError(404, text(locale, "Appointments are not open.", "অ্যাপয়েন্টমেন্ট খোলা নেই।"));
  const place = await placeWindow(doctorId, query.chamberId, locale);
  const openToday = place.openDays.includes(weekday(query.date));
  const generated = openToday ? buildSlots(place.opensAt, place.closesAt) : [];
  const taken = await takenTimes(doctorId, query.date);
  return {
    date: query.date,
    dateText: dateText(query.date),
    chamberId: query.chamberId || null,
    chamberName: place.chamberName,
    feeText: place.feeText,
    open: openToday && generated.length > 0,
    slots: generated.map((slot) => ({ ...slot, available: !taken.has(slot.time) })),
  };
}

async function assertFreeTime(doctorId, iso, time, exceptId, locale) {
  const taken = await takenTimes(doctorId, iso, exceptId);
  if (taken.has(time)) {
    throw new HttpError(409, text(locale, "This time is already booked.", "এই সময় আগে থেকে বুক করা আছে।"));
  }
}

async function checkedTime(doctorId, body, exceptId, locale, clinic) {
  const chamberId = body.chamberId === undefined ? undefined : body.chamberId;
  const place = await placeWindow(doctorId, chamberId || null, locale);
  const time = body.appointmentTime;
  if (!time) {
    if (!clinic || chamberId) {
      throw new HttpError(400, text(locale, "appointmentTime is not valid.", "appointmentTime সঠিক নয়।"));
    }
    return { place, time: null, serial: null };
  }
  const allowed = buildSlots(place.opensAt, place.closesAt);
  const slot = allowed.find((item) => item.time === time);
  const dayOpen = place.openDays.includes(weekday(body.appointmentDate));
  if (!dayOpen || !slot) {
    throw new HttpError(400, text(locale, "appointmentTime is not valid.", "appointmentTime সঠিক নয়।"));
  }
  await assertFreeTime(doctorId, body.appointmentDate, time, exceptId, locale);
  return { place, time, serial: slot.serial };
}

async function listAppointments(user, query, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const where = { doctorId };
  if (query.status) where.status = query.status;
  if (query.search) {
    where.OR = [
      { patientName: { contains: query.search, mode: "insensitive" } },
      { phone: { contains: query.search, mode: "insensitive" } },
      { serviceLabel: { contains: query.search, mode: "insensitive" } },
      { email: { contains: query.search, mode: "insensitive" } },
    ];
  }
  const [total, rows, grouped] = await Promise.all([
    prisma.appointment.count({ where }),
    prisma.appointment.findMany({
      where,
      orderBy: [{ appointmentDate: "asc" }, { appointmentTime: "asc" }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      include: { chamber: true },
    }),
    prisma.appointment.groupBy({
      by: ["status"],
      where: { doctorId },
      _count: { _all: true },
    }),
  ]);
  const counts = { all: 0, pending: 0, confirmed: 0, completed: 0, cancelled: 0 };
  for (const row of grouped) {
    counts.all += row._count._all;
    counts[row.status.toLowerCase()] = row._count._all;
  }
  const showingFrom = total === 0 ? 0 : (query.page - 1) * query.limit + 1;
  const showingTo = Math.min(query.page * query.limit, total);
  const items = [];
  for (const row of rows) {
    const place = row.chamber
      ? {
          opensAt: row.chamber.opensAt,
          chamberName: row.chamber.name,
          feeText: row.chamber.offlineFeeText,
        }
      : await placeWindow(doctorId, null, locale);
    items.push(present(row, place));
  }
  return {
    items,
    page: query.page,
    limit: query.limit,
    total,
    showingFrom: showingFrom > total ? 0 : showingFrom,
    showingTo: showingFrom > total ? 0 : showingTo,
    counts,
  };
}

async function getAppointment(user, id, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const row = await prisma.appointment.findFirst({ where: { id, doctorId }, include: { chamber: true } });
  if (!row) throw new HttpError(404, text(locale, "Appointment not found.", "অ্যাপয়েন্টমেন্ট পাওয়া যায়নি।"));
  const place = row.chamber
    ? { opensAt: row.chamber.opensAt, chamberName: row.chamber.name, feeText: row.chamber.offlineFeeText }
    : await placeWindow(doctorId, null, locale);
  return present(row, place);
}

async function createAppointment(user, body, locale, clinic) {
  const doctorId = clinic ? await assertCanEdit(user, locale) : await publicDoctorId();
  if (!doctorId) throw new HttpError(404, text(locale, "Appointments are not open.", "অ্যাপয়েন্টমেন্ট খোলা নেই।"));
  const snapshot = await serviceSnapshot(doctorId, body, locale);
  const checked = await checkedTime(doctorId, { ...body, chamberId: body.chamberId || null }, null, locale, clinic);
  const phone = body.phone ? normalizePhone(body.phone) : null;
  const row = await prisma.$transaction(async (tx) => {
    if (checked.time) {
      const clash = await tx.appointment.findFirst({
        where: {
          doctorId,
          appointmentDate: new Date(`${body.appointmentDate}T00:00:00.000Z`),
          appointmentTime: checked.time,
          status: { not: "CANCELLED" },
        },
        select: { id: true },
      });
      if (clash) {
        throw new HttpError(409, text(locale, "This time is already booked.", "এই সময় আগে থেকে বুক করা আছে।"));
      }
    }
    return tx.appointment.create({
      data: {
        doctorId,
        patientId: user && user.role === "PATIENT" && user.patientRecord ? user.patientRecord.id : null,
        createdById: user ? user.id : null,
        patientName: body.patientName,
        phone,
        email: body.email || null,
        serviceLabel: snapshot.serviceLabel,
        serviceId: snapshot.serviceId,
        homeServiceId: snapshot.homeServiceId,
        chamberId: body.chamberId || null,
        appointmentDate: new Date(`${body.appointmentDate}T00:00:00.000Z`),
        appointmentTime: checked.time,
        status: clinic && body.status ? body.status : "PENDING",
        source: clinic ? "CLINIC" : "WEBSITE",
        notes: body.notes || null,
      },
      include: { chamber: true },
    });
  });
  return { ...present(row, checked.place), serial: checked.serial };
}

async function updateAppointment(user, id, body, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const existing = await prisma.appointment.findFirst({ where: { id, doctorId }, include: { chamber: true } });
  if (!existing) throw new HttpError(404, text(locale, "Appointment not found.", "অ্যাপয়েন্টমেন্ট পাওয়া যায়নি।"));
  const next = {
    chamberId: body.chamberId === undefined ? existing.chamberId : body.chamberId,
    appointmentDate: body.appointmentDate || isoDate(existing.appointmentDate),
    appointmentTime: body.appointmentTime === undefined ? existing.appointmentTime : body.appointmentTime,
  };
  const scheduleChanged =
    body.chamberId !== undefined || body.appointmentDate !== undefined || body.appointmentTime !== undefined;
  let place = existing.chamber
    ? { opensAt: existing.chamber.opensAt, chamberName: existing.chamber.name, feeText: existing.chamber.offlineFeeText }
    : await placeWindow(doctorId, null, locale);
  let serial = existing.appointmentTime ? serialFor(place.opensAt, existing.appointmentTime) : null;
  if (scheduleChanged && next.appointmentTime) {
    const checked = await checkedTime(doctorId, next, id, locale, true);
    place = checked.place;
    serial = checked.serial;
  } else if (scheduleChanged) {
    place = await placeWindow(doctorId, next.chamberId, locale);
    serial = null;
    if (next.chamberId) {
      throw new HttpError(400, text(locale, "appointmentTime is not valid.", "appointmentTime সঠিক নয়।"));
    }
  }
  const snapshot = body.serviceId || body.homeServiceId ? await serviceSnapshot(doctorId, body, locale) : null;
  const row = await prisma.appointment.update({
    where: { id },
    data: {
      ...(body.patientName !== undefined ? { patientName: body.patientName } : {}),
      ...(body.phone !== undefined ? { phone: body.phone ? normalizePhone(body.phone) : null } : {}),
      ...(body.email !== undefined ? { email: body.email } : {}),
      ...(body.notes !== undefined ? { notes: body.notes } : {}),
      ...(body.status !== undefined ? { status: body.status } : {}),
      ...(snapshot
        ? { serviceId: snapshot.serviceId, homeServiceId: snapshot.homeServiceId, serviceLabel: snapshot.serviceLabel }
        : {}),
      ...(scheduleChanged
        ? {
            chamberId: next.chamberId,
            appointmentDate: new Date(`${next.appointmentDate}T00:00:00.000Z`),
            appointmentTime: next.appointmentTime,
          }
        : {}),
    },
    include: { chamber: true },
  });
  if (body.status !== undefined && body.status !== existing.status && existing.patientId) {
    const when = [isoDate(row.appointmentDate), clockText(row.appointmentTime)].filter(Boolean).join(" ");
    await patientAppointment(existing.patientId, body.status, when);
  }
  return { ...present(row, place), serial };
}

async function deleteAppointment(user, id, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const existing = await prisma.appointment.findFirst({ where: { id, doctorId }, select: { id: true } });
  if (!existing) throw new HttpError(404, text(locale, "Appointment not found.", "অ্যাপয়েন্টমেন্ট পাওয়া যায়নি।"));
  await prisma.appointment.delete({ where: { id } });
  return { message: text(locale, "Appointment deleted.", "অ্যাপয়েন্টমেন্ট মুছে ফেলা হয়েছে।") };
}

module.exports = { slots, listAppointments, getAppointment, createAppointment, updateAppointment, deleteAppointment };
