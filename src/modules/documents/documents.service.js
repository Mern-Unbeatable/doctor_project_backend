const path = require("path");
const { prisma } = require("../../shared/lib/prisma");
const { clinicDocument, patientDocument } = require("../../shared/notices");
const { HttpError } = require("../../shared/http/errors");
const { publicBase, removeStoredImage, saveDocument, storedFilePath } = require("../../shared/uploads");

const TYPE_TEXT = {
  PRESCRIPTION: "Prescription",
  MEDICAL_REPORT: "Medical report",
  DOCUMENT: "Document",
  DOCUMENT_IMAGE: "Document image",
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

function text(locale, en, bn) {
  return locale === "bn" ? bn : en;
}

function sizeText(bytes) {
  if (!bytes) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  const mb = bytes / (1024 * 1024);
  return `${mb >= 10 ? Math.round(mb) : mb.toFixed(1).replace(/\.0$/, "")} MB`;
}

function uploadedAtText(value) {
  const date = new Date(new Date(value).getTime() + DHAKA_OFFSET_MS);
  let hours = date.getUTCHours();
  const minutes = String(date.getUTCMinutes()).padStart(2, "0");
  const suffix = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}, ${date.getUTCFullYear()}, ${hours}.${minutes} ${suffix}`;
}

function present(row, baseUrl) {
  return {
    id: row.id,
    patientId: row.patientId,
    name: row.name,
    type: row.type,
    typeText: TYPE_TEXT[row.type] || row.type,
    fileName: row.fileName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    sizeText: sizeText(row.sizeBytes),
    uploadedAt: row.createdAt,
    uploadedAtText: uploadedAtText(row.createdAt),
    uploadedByPhone: row.uploadedBy && row.uploadedBy.phone ? row.uploadedBy.phone : "",
    viewUrl: `${baseUrl}/api/documents/${row.id}/file`,
    downloadUrl: `${baseUrl}/api/documents/${row.id}/download`,
  };
}

async function clinicDoctorId(user) {
  if (!user) return null;
  if (user.role === "DOCTOR" && user.doctorProfile) return user.id;
  if (user.role === "COMPOUNDER" && user.compounderProfile) {
    const grant = await prisma.compounderPermission.findUnique({
      where: { compounderId_area: { compounderId: user.id, area: "DOCUMENTS" } },
    });
    if (grant && grant.allowed) return user.compounderProfile.doctorId;
  }
  return null;
}

async function actor(user, locale) {
  if (user && user.role === "PATIENT") {
    if (!user.patientRecord) {
      throw new HttpError(403, text(locale, "You do not have a patient record.", "আপনার রোগীর তথ্য নেই।"));
    }
    return { kind: "PATIENT", patientId: user.patientRecord.id };
  }
  const doctorId = await clinicDoctorId(user);
  if (!doctorId) {
    throw new HttpError(403, text(locale, "You cannot open documents.", "আপনি ডকুমেন্ট দেখতে পারবেন না।"));
  }
  return { kind: "CLINIC", doctorId };
}

async function ownedPatient(actorInfo, patientId, locale) {
  if (actorInfo.kind === "PATIENT") {
    if (patientId && patientId !== actorInfo.patientId) {
      throw new HttpError(403, text(locale, "You cannot open this document.", "আপনি এই ডকুমেন্ট দেখতে পারবেন না।"));
    }
    return actorInfo.patientId;
  }
  if (!patientId) {
    throw new HttpError(400, text(locale, "Choose a patient.", "একজন রোগী বেছে নিন।"));
  }
  const patient = await prisma.patient.findFirst({
    where: { id: patientId, doctorId: actorInfo.doctorId },
    select: { id: true },
  });
  if (!patient) throw new HttpError(404, text(locale, "Patient not found.", "রোগী পাওয়া যায়নি।"));
  return patient.id;
}

const documentInclude = { uploadedBy: { select: { phone: true } } };

async function listDocuments(user, query, locale, baseUrl) {
  const actorInfo = await actor(user, locale);
  const patientId = await ownedPatient(actorInfo, query.patientId, locale);
  const where = { patientId };
  const total = await prisma.patientDocument.count({ where });
  const rows = await prisma.patientDocument.findMany({
    where,
    include: documentInclude,
    orderBy: { createdAt: "desc" },
    skip: (query.page - 1) * query.limit,
    take: query.limit,
  });
  return {
    items: rows.map((row) => present(row, baseUrl)),
    page: query.page,
    limit: query.limit,
    total,
  };
}

async function sendDocument(user, body, file, locale, baseUrl) {
  if (!file) throw new HttpError(400, text(locale, "Choose a file.", "একটি ফাইল বেছে নিন।"));
  const actorInfo = await actor(user, locale);
  const patientId = await ownedPatient(actorInfo, body.patientId, locale);
  const fileUrl = await saveDocument(file, baseUrl);
  let row;
  try {
    row = await prisma.patientDocument.create({
      data: {
        patientId,
        uploadedById: user.id,
        name: body.name,
        type: body.type,
        fileUrl,
        fileName: path.basename(file.originalname || "document"),
        mimeType: file.mimetype || "application/octet-stream",
        sizeBytes: file.size || file.buffer.length,
      },
      include: documentInclude,
    });
  } catch (error) {
    await removeStoredImage(fileUrl);
    throw error;
  }
  if (actorInfo.kind === "PATIENT") {
    await clinicDocument({
      doctorId: user.patientRecord.doctorId,
      patientId,
      phone: user.phone || "",
      document: row,
    });
  } else {
    await patientDocument(patientId, row);
  }
  return present(row, baseUrl);
}

async function loadDocument(user, id, locale) {
  const actorInfo = await actor(user, locale);
  const row = await prisma.patientDocument.findUnique({
    where: { id },
    include: { ...documentInclude, patient: { select: { id: true, doctorId: true } } },
  });
  if (!row) throw new HttpError(404, text(locale, "Document not found.", "ডকুমেন্ট পাওয়া যায়নি।"));
  if (actorInfo.kind === "PATIENT" && row.patientId !== actorInfo.patientId) {
    throw new HttpError(403, text(locale, "You cannot open this document.", "আপনি এই ডকুমেন্ট দেখতে পারবেন না।"));
  }
  if (actorInfo.kind === "CLINIC" && row.patient.doctorId !== actorInfo.doctorId) {
    throw new HttpError(404, text(locale, "Document not found.", "ডকুমেন্ট পাওয়া যায়নি।"));
  }
  return row;
}

async function getDocument(user, id, locale, baseUrl) {
  const row = await loadDocument(user, id, locale);
  return present(row, baseUrl);
}

async function openDocument(user, id, locale) {
  const row = await loadDocument(user, id, locale);
  const fullPath = storedFilePath(row.fileUrl);
  if (!fullPath) throw new HttpError(404, text(locale, "Document not found.", "ডকুমেন্ট পাওয়া যায়নি।"));
  return row;
}

async function deleteDocument(user, id, locale) {
  const doctorId = await clinicDoctorId(user);
  if (!doctorId) {
    throw new HttpError(403, text(locale, "You cannot delete this document.", "আপনি এই ডকুমেন্ট মুছতে পারবেন না।"));
  }
  const row = await prisma.patientDocument.findUnique({
    where: { id },
    include: { patient: { select: { doctorId: true } } },
  });
  if (!row || row.patient.doctorId !== doctorId) {
    throw new HttpError(404, text(locale, "Document not found.", "ডকুমেন্ট পাওয়া যায়নি।"));
  }
  await prisma.patientDocument.delete({ where: { id: row.id } });
  await removeStoredImage(row.fileUrl);
  return { message: text(locale, "Document removed.", "ডকুমেন্ট মুছে ফেলা হয়েছে।") };
}

function requestBase(req) {
  return publicBase(req);
}

module.exports = {
  listDocuments,
  sendDocument,
  getDocument,
  openDocument,
  deleteDocument,
  requestBase,
};
