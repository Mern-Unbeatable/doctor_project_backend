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

async function collectionScope(user, locale) {
  if (user.role === "DOCTOR" && user.doctorProfile) return { doctorId: user.id, chamberId: null };
  if (user.role === "COMPOUNDER" && user.compounderProfile) {
    const grant = await prisma.compounderPermission.findUnique({
      where: { compounderId_area: { compounderId: user.id, area: "COLLECTIONS" } },
    });
    if (grant && grant.allowed) {
      if (!user.compounderProfile.chamberId) {
        throw new HttpError(403, text(locale, "You cannot record collections.", "আপনি কালেকশন রাখতে পারবেন না।"));
      }
      return { doctorId: user.compounderProfile.doctorId, chamberId: user.compounderProfile.chamberId };
    }
  }
  throw new HttpError(403, text(locale, "You cannot change collections.", "আপনি কালেকশন বদলাতে পারবেন না।"));
}

function assertOwnChamber(scope, chamberId, locale) {
  if (scope.chamberId && chamberId !== scope.chamberId) {
    throw new HttpError(
      403,
      text(locale, "You can record collections for your chamber only.", "আপনি শুধু নিজের চেম্বারের কালেকশন রাখতে পারবেন।"),
    );
  }
}

async function lookupPatient(user, query, locale) {
  const scope = await collectionScope(user, locale);
  const phone = normalizePhone(query.phone);
  if (!phone) throw new HttpError(400, text(locale, "phone is not valid.", "phone সঠিক নয়।"));
  const appointment = await prisma.appointment.findFirst({
    where: {
      doctorId: scope.doctorId,
      phone,
      ...(scope.chamberId ? { chamberId: scope.chamberId } : {}),
    },
    orderBy: [{ appointmentDate: "desc" }, { createdAt: "desc" }],
    select: { patientName: true, phone: true, chamberId: true, appointmentDate: true },
  });
  const date = appointment ? isoDate(appointment.appointmentDate) : null;
  return {
    patientName: appointment ? appointment.patientName : "",
    patientPhone: phone,
    chamberId: scope.chamberId || (appointment ? appointment.chamberId : null),
    date,
    dateText: dateText(date),
  };
}

async function listCollections(user, query, locale) {
  const scope = await collectionScope(user, locale);
  const where = { doctorId: scope.doctorId, channel: "CHAMBER" };
  if (scope.chamberId) where.chamberId = scope.chamberId;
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
  const scope = await collectionScope(user, locale);
  assertOwnChamber(scope, body.chamberId, locale);
  const doctorId = scope.doctorId;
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
  const scope = await collectionScope(user, locale);
  assertOwnChamber(scope, body.chamberId, locale);
  const doctorId = scope.doctorId;
  const existing = await prisma.incomeEntry.findFirst({
    where: { id, doctorId, channel: "CHAMBER", ...(scope.chamberId ? { chamberId: scope.chamberId } : {}) },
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
  const scope = await collectionScope(user, locale);
  const existing = await prisma.incomeEntry.findFirst({
    where: {
      id,
      doctorId: scope.doctorId,
      channel: "CHAMBER",
      ...(scope.chamberId ? { chamberId: scope.chamberId } : {}),
    },
    select: { id: true },
  });
  if (!existing) throw new HttpError(404, text(locale, "Collection not found.", "কালেকশন পাওয়া যায়নি।"));
  await prisma.incomeEntry.delete({ where: { id: existing.id } });
  return { message: text(locale, "Collection removed.", "কালেকশন মুছে ফেলা হয়েছে।") };
}

module.exports = { lookupPatient, listCollections, createCollection, updateCollection, deleteCollection };
