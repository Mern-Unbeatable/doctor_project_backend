const { prisma } = require("../../shared/lib/prisma");
const { HttpError } = require("../../shared/http/errors");
const { normalizePhone } = require("../../shared/phone");
const { patientsPdf } = require("./patients.pdf");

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
  return `${Number(month)}/${Number(day)}/${year}`;
}

function present(row) {
  const lastVisit = isoDate(row.lastVisit);
  return {
    id: row.id,
    doctorId: row.doctorId,
    userId: row.userId,
    fullName: row.fullName,
    age: row.age,
    gender: row.gender,
    phone: row.phone,
    email: row.email,
    mainCondition: row.mainCondition,
    consultationType: row.consultationType,
    visitCount: row.visitCount,
    lastVisit,
    lastVisitText: dateText(lastVisit),
    notes: row.notes,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function editorDoctorId(user) {
  if (!user) return null;
  if (user.role === "DOCTOR" && user.doctorProfile) return user.id;
  if (user.role === "COMPOUNDER" && user.compounderProfile) {
    const grant = await prisma.compounderPermission.findUnique({
      where: { compounderId_area: { compounderId: user.id, area: "PATIENTS" } },
    });
    if (grant && grant.allowed) return user.compounderProfile.doctorId;
  }
  return null;
}

async function assertCanEdit(user, locale) {
  const doctorId = await editorDoctorId(user);
  if (!doctorId) {
    throw new HttpError(403, text(locale, "You cannot change patients.", "আপনি রোগীর তথ্য বদলাতে পারবেন না।"));
  }
  return doctorId;
}

function storedPhone(value) {
  if (value === undefined) return undefined;
  if (!value) return null;
  return normalizePhone(value);
}

function conflict(error, locale) {
  if (!error || error.code !== "P2002") return null;
  const target = Array.isArray(error.meta && error.meta.target) ? error.meta.target.join(" ") : "";
  if (target.includes("email")) {
    return new HttpError(409, text(locale, "That email is already in use.", "এই ইমেইল আগে থেকে আছে।"));
  }
  if (target.includes("phone")) {
    return new HttpError(409, text(locale, "That phone is already in use.", "এই ফোন নম্বর আগে থেকে আছে।"));
  }
  return new HttpError(409, text(locale, "That patient already exists.", "এই রোগী আগে থেকে আছে।"));
}

function patientWhere(doctorId, search, consultationType) {
  const where = { doctorId };
  if (consultationType) where.consultationType = consultationType;
  if (search) {
    where.OR = [
      { fullName: { contains: search, mode: "insensitive" } },
      { phone: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
      { mainCondition: { contains: search, mode: "insensitive" } },
    ];
  }
  return where;
}

async function listPatients(user, query, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const where = patientWhere(doctorId, query.search, query.consultationType);
  const total = await prisma.patient.count({ where });
  const rows = await prisma.patient.findMany({
    where,
    orderBy: [{ fullName: "asc" }, { createdAt: "asc" }],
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

async function exportPatients(user, query, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const [rows, doctor] = await Promise.all([
    prisma.patient.findMany({
      where: patientWhere(doctorId, query.search, query.consultationType),
      orderBy: [{ fullName: "asc" }, { createdAt: "asc" }],
    }),
    prisma.doctorProfile.findUnique({
      where: { id: doctorId },
      select: { fullName: true, specialty: true },
    }),
  ]);
  return patientsPdf(rows, {
    doctorName: doctor ? doctor.fullName : "",
    specialty: doctor ? doctor.specialty : "",
    search: query.search || "",
  });
}

async function getPatient(user, id, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const row = await prisma.patient.findFirst({ where: { id, doctorId } });
  if (!row) throw new HttpError(404, text(locale, "Patient not found.", "রোগী পাওয়া যায়নি।"));
  return present(row);
}

async function createPatient(user, body, locale) {
  const doctorId = await assertCanEdit(user, locale);
  try {
    const row = await prisma.patient.create({
      data: {
        doctorId,
        fullName: body.fullName,
        age: body.age,
        gender: body.gender || null,
        phone: storedPhone(body.phone),
        email: body.email || null,
        mainCondition: body.mainCondition || null,
        consultationType: body.consultationType || "OFFLINE",
        visitCount: body.visitCount ?? 0,
        lastVisit: body.lastVisit ? new Date(`${body.lastVisit}T00:00:00.000Z`) : null,
        notes: body.notes || null,
      },
    });
    return present(row);
  } catch (error) {
    const http = conflict(error, locale);
    if (http) throw http;
    throw error;
  }
}

async function updatePatient(user, id, body, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const existing = await prisma.patient.findFirst({ where: { id, doctorId }, select: { id: true } });
  if (!existing) throw new HttpError(404, text(locale, "Patient not found.", "রোগী পাওয়া যায়নি।"));
  const data = {};
  if (body.fullName !== undefined) data.fullName = body.fullName;
  if (body.age !== undefined) data.age = body.age;
  if (body.gender !== undefined) data.gender = body.gender;
  if (body.phone !== undefined) data.phone = storedPhone(body.phone);
  if (body.email !== undefined) data.email = body.email;
  if (body.mainCondition !== undefined) data.mainCondition = body.mainCondition;
  if (body.consultationType !== undefined) data.consultationType = body.consultationType;
  if (body.visitCount !== undefined) data.visitCount = body.visitCount;
  if (body.lastVisit !== undefined) data.lastVisit = body.lastVisit ? new Date(`${body.lastVisit}T00:00:00.000Z`) : null;
  if (body.notes !== undefined) data.notes = body.notes;
  try {
    const row = await prisma.patient.update({ where: { id }, data });
    return present(row);
  } catch (error) {
    const http = conflict(error, locale);
    if (http) throw http;
    throw error;
  }
}

async function deletePatient(user, id, locale) {
  const doctorId = await assertCanEdit(user, locale);
  const existing = await prisma.patient.findFirst({ where: { id, doctorId }, select: { id: true } });
  if (!existing) throw new HttpError(404, text(locale, "Patient not found.", "রোগী পাওয়া যায়নি।"));
  await prisma.patient.delete({ where: { id } });
  return { message: text(locale, "Patient deleted.", "রোগী মুছে ফেলা হয়েছে।") };
}

module.exports = { listPatients, exportPatients, getPatient, createPatient, updatePatient, deletePatient };
