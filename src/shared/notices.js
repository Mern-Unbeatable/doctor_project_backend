const { prisma } = require("./lib/prisma");

function snippet(value) {
  const text = String(value || "").trim();
  if (text.length <= 80) return text;
  return `${text.slice(0, 77)}...`;
}

async function patientDocument(patientId, document) {
  const prescription = document.type === "PRESCRIPTION";
  await prisma.notification.create({
    data: {
      patientId,
      type: prescription ? "PRESCRIPTION_READY" : "GENERAL",
      title: prescription
        ? { en: "Prescription ready", bn: "প্রেসক্রিপশন প্রস্তুত" }
        : { en: "New document", bn: "নতুন ডকুমেন্ট" },
      body: { en: document.name, bn: document.name },
      documentId: document.id,
    },
  });
}

async function clinicDocument({ doctorId, patientId, phone, document }) {
  await prisma.clinicNotice.create({
    data: {
      doctorId,
      kind: "DOCUMENT",
      patientId,
      phone: phone || "",
      title: document.name,
      documentId: document.id,
    },
  });
}

async function patientAppointment(patientId, status, whenText) {
  const copy = {
    CONFIRMED: { en: "Appointment confirmed", bn: "অ্যাপয়েন্টমেন্ট নিশ্চিত" },
    CANCELLED: { en: "Appointment cancelled", bn: "অ্যাপয়েন্টমেন্ট বাতিল" },
    COMPLETED: { en: "Appointment completed", bn: "অ্যাপয়েন্টমেন্ট সম্পন্ন" },
    PENDING: { en: "Appointment pending", bn: "অ্যাপয়েন্টমেন্ট অপেক্ষমাণ" },
  };
  const title = copy[status] || copy.PENDING;
  await prisma.notification.create({
    data: {
      patientId,
      type: "APPOINTMENT",
      title,
      body: { en: whenText, bn: whenText },
    },
  });
}

async function patientMessage(patientId, body) {
  const line = snippet(body);
  await prisma.notification.create({
    data: {
      patientId,
      type: "GENERAL",
      title: { en: "New message", bn: "নতুন বার্তা" },
      body: { en: line, bn: line },
    },
  });
}

async function clinicMessage({ doctorId, patientId, phone, conversationId, body }) {
  await prisma.clinicNotice.create({
    data: {
      doctorId,
      kind: "MESSAGE",
      patientId,
      phone: phone || "",
      title: snippet(body),
      conversationId,
    },
  });
}

module.exports = { patientDocument, clinicDocument, patientAppointment, patientMessage, clinicMessage };
