const { prisma } = require("../../shared/lib/prisma");
const { HttpError } = require("../../shared/http/errors");
const { normalizePhone } = require("../../shared/phone");

function text(locale, en, bn) {
  return locale === "bn" ? bn : en;
}

function isoDate(value) {
  if (!value) return null;
  const date = new Date(value);
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${date.getUTCFullYear()}-${month}-${day}`;
}

function dateText(iso) {
  if (!iso) return "";
  const [year, month, day] = iso.split("-");
  return `${month}/${day}/${year}`;
}

function money(value) {
  const amount = Number(value || 0);
  return Math.round(amount * 100) / 100;
}

function cents(value) {
  return Math.round(Number(value || 0) * 100);
}

function fromCents(value) {
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

function splitAmount(amount, chargeType, chargeAmount) {
  const collected = cents(amount);
  let hospital = 0;
  if (chargeType === "FIXED") hospital = cents(chargeAmount);
  if (chargeType === "PERCENT") hospital = Math.round((collected * cents(chargeAmount)) / 10000);
  if (hospital < 0) hospital = 0;
  if (hospital > collected) hospital = collected;
  return {
    amount: fromCents(collected),
    hospitalAmount: fromCents(hospital),
    netAmount: fromCents(collected - hospital),
  };
}

function present(row) {
  const date = isoDate(row.occurredOn);
  return {
    id: row.id,
    date,
    dateText: dateText(date),
    chamberId: row.chamberId,
    chamberName: row.chamber ? row.chamber.name : null,
    patientName: row.patientName,
    patientPhone: row.patientPhone,
    amount: money(row.amount),
    hospitalAmount: money(row.hospitalAmount),
    netAmount: money(row.netAmount),
    currency: row.currency,
    note: row.note,
    createdAt: row.createdAt,
  };
}

async function assertCanEdit(user, locale) {
  if (user.role === "DOCTOR" && user.doctorProfile) return user.id;
  if (user.role === "COMPOUNDER" && user.compounderProfile) {
    const grant = await prisma.compounderPermission.findUnique({
      where: { compounderId_area: { compounderId: user.id, area: "COLLECTIONS" } },
    });
    if (grant && grant.allowed) return user.compounderProfile.doctorId;
  }
  throw new HttpError(403, text(locale, "You cannot change collections.", "আপনি কালেকশন বদলাতে পারবেন না।"));
}

async function lookupPatient(user, query, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const phone = normalizePhone(query.phone);
  if (!phone) throw new HttpError(400, text(locale, "phone is not valid.", "phone সঠিক নয়।"));
  const appointment = await prisma.appointment.findFirst({
    where: { doctorId, phone },
    orderBy: [{ appointmentDate: "desc" }, { createdAt: "desc" }],
    select: { patientName: true, phone: true, chamberId: true, appointmentDate: true },
  });
  const date = appointment ? isoDate(appointment.appointmentDate) : null;
  return {
    patientName: appointment ? appointment.patientName : "",
    patientPhone: phone,
    chamberId: appointment ? appointment.chamberId : null,
    date,
    dateText: dateText(date),
  };
}

async function listCollections(user, query, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const where = { doctorId, channel: "CHAMBER" };
  if (query.search) {
    where.OR = [
      { patientName: { contains: query.search, mode: "insensitive" } },
      { patientPhone: { contains: query.search, mode: "insensitive" } },
    ];
  }
  const [total, rows, sums] = await Promise.all([
    prisma.incomeEntry.count({ where }),
    prisma.incomeEntry.findMany({
      where,
      include: { chamber: { select: { name: true } } },
      orderBy: [{ occurredOn: "desc" }, { createdAt: "desc" }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    prisma.incomeEntry.aggregate({
      where,
      _sum: { amount: true, hospitalAmount: true, netAmount: true },
    }),
  ]);
  const showingFrom = total === 0 ? 0 : (query.page - 1) * query.limit + 1;
  const showingTo = Math.min(query.page * query.limit, total);
  return {
    items: rows.map(present),
    page: query.page,
    limit: query.limit,
    total,
    showingFrom: showingFrom > total ? 0 : showingFrom,
    showingTo: showingFrom > total ? 0 : showingTo,
    collected: money(sums._sum.amount),
    hospital: money(sums._sum.hospitalAmount),
    net: money(sums._sum.netAmount),
  };
}

async function createCollection(user, body, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const chamber = await prisma.chamber.findFirst({
    where: { id: body.chamberId, doctorId },
    select: { id: true, hospitalCharge: true, hospitalChargeAmount: true },
  });
  if (!chamber) throw new HttpError(400, text(locale, "chamberId is not valid.", "chamberId সঠিক নয়।"));
  const split = splitAmount(body.amount, chamber.hospitalCharge, chamber.hospitalChargeAmount);
  const phone = body.patientPhone ? normalizePhone(body.patientPhone) : null;
  const row = await prisma.incomeEntry.create({
    data: {
      doctorId,
      createdById: user.id,
      channel: "CHAMBER",
      chamberId: chamber.id,
      patientName: body.patientName,
      patientPhone: phone || null,
      amount: split.amount,
      hospitalAmount: split.hospitalAmount,
      netAmount: split.netAmount,
      currency: "BDT",
      occurredOn: new Date(`${body.date}T00:00:00.000Z`),
      note: body.note,
    },
    include: { chamber: { select: { name: true } } },
  });
  return present(row);
}

async function updateCollection(user, id, body, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const existing = await prisma.incomeEntry.findFirst({
    where: { id, doctorId, channel: "CHAMBER" },
    select: { id: true },
  });
  if (!existing) throw new HttpError(404, text(locale, "Collection not found.", "কালেকশন পাওয়া যায়নি।"));
  const chamber = await prisma.chamber.findFirst({
    where: { id: body.chamberId, doctorId },
    select: { id: true, hospitalCharge: true, hospitalChargeAmount: true },
  });
  if (!chamber) throw new HttpError(400, text(locale, "chamberId is not valid.", "chamberId সঠিক নয়।"));
  const split = splitAmount(body.amount, chamber.hospitalCharge, chamber.hospitalChargeAmount);
  const phone = body.patientPhone ? normalizePhone(body.patientPhone) : null;
  const row = await prisma.incomeEntry.update({
    where: { id: existing.id },
    data: {
      chamberId: chamber.id,
      patientName: body.patientName,
      patientPhone: phone || null,
      amount: split.amount,
      hospitalAmount: split.hospitalAmount,
      netAmount: split.netAmount,
      occurredOn: new Date(`${body.date}T00:00:00.000Z`),
      note: body.note,
    },
    include: { chamber: { select: { name: true } } },
  });
  return present(row);
}

async function deleteCollection(user, id, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const existing = await prisma.incomeEntry.findFirst({
    where: { id, doctorId, channel: "CHAMBER" },
    select: { id: true },
  });
  if (!existing) throw new HttpError(404, text(locale, "Collection not found.", "কালেকশন পাওয়া যায়নি।"));
  await prisma.incomeEntry.delete({ where: { id: existing.id } });
  return { message: text(locale, "Collection removed.", "কালেকশন মুছে ফেলা হয়েছে।") };
}

module.exports = { lookupPatient, listCollections, createCollection, updateCollection, deleteCollection };
