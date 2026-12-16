const { prisma } = require("../../shared/lib/prisma");
const { HttpError } = require("../../shared/http/errors");

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

function text(locale, en, bn) {
  return locale === "bn" ? bn : en;
}

function clockText(value) {
  const date = new Date(new Date(value).getTime() + DHAKA_OFFSET_MS);
  let hours = date.getUTCHours();
  const minutes = String(date.getUTCMinutes()).padStart(2, "0");
  const suffix = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}, ${date.getUTCFullYear()}, ${hours}:${minutes} ${suffix}`;
}

function audience(user, locale) {
  if (user && user.role === "PATIENT" && user.patientRecord) {
    return { kind: "PATIENT", patientId: user.patientRecord.id };
  }
  if (user && user.role === "DOCTOR" && user.doctorProfile) {
    return { kind: "CLINIC", doctorId: user.id };
  }
  if (user && user.role === "COMPOUNDER" && user.compounderProfile) {
    return { kind: "CLINIC", doctorId: user.compounderProfile.doctorId };
  }
  throw new HttpError(403, text(locale, "You cannot open notifications.", "আপনি বিজ্ঞপ্তি দেখতে পারবেন না।"));
}

function patientItem(row, baseUrl) {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    documentId: row.documentId,
    viewUrl: row.documentId ? `${baseUrl}/api/documents/${row.documentId}/file` : null,
    read: Boolean(row.readAt),
    createdAt: row.createdAt,
    createdAtText: clockText(row.createdAt),
  };
}

function clinicText(row) {
  const who = row.phone || "a patient";
  if (row.kind === "DOCUMENT") return `New document uploaded by ${who}: '${row.title}'`;
  return `New message from ${who}: '${row.title}'`;
}

function clinicItem(row, baseUrl) {
  return {
    id: row.id,
    kind: row.kind,
    text: clinicText(row),
    phone: row.phone,
    title: row.title,
    documentId: row.documentId,
    viewUrl: row.documentId ? `${baseUrl}/api/documents/${row.documentId}/file` : null,
    conversationId: row.conversationId,
    read: Boolean(row.readAt),
    createdAt: row.createdAt,
    createdAtText: clockText(row.createdAt),
  };
}

async function listNotifications(user, locale, baseUrl) {
  const who = audience(user, locale);
  if (who.kind === "PATIENT") {
    const rows = await prisma.notification.findMany({
      where: { patientId: who.patientId },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return {
      role: "PATIENT",
      unreadCount: rows.filter((row) => !row.readAt).length,
      items: rows.map((row) => patientItem(row, baseUrl)),
    };
  }
  const rows = await prisma.clinicNotice.findMany({
    where: { doctorId: who.doctorId },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return {
    role: "CLINIC",
    unreadCount: rows.filter((row) => !row.readAt).length,
    items: rows.map((row) => clinicItem(row, baseUrl)),
  };
}

async function markRead(user, id, locale, baseUrl) {
  const who = audience(user, locale);
  if (who.kind === "PATIENT") {
    const row = await prisma.notification.findFirst({ where: { id, patientId: who.patientId } });
    if (!row) throw new HttpError(404, text(locale, "Notification not found.", "বিজ্ঞপ্তি পাওয়া যায়নি।"));
    const saved = row.readAt
      ? row
      : await prisma.notification.update({ where: { id: row.id }, data: { readAt: new Date() } });
    return patientItem(saved, baseUrl);
  }
  const row = await prisma.clinicNotice.findFirst({ where: { id, doctorId: who.doctorId } });
  if (!row) throw new HttpError(404, text(locale, "Notification not found.", "বিজ্ঞপ্তি পাওয়া যায়নি।"));
  const saved = row.readAt
    ? row
    : await prisma.clinicNotice.update({ where: { id: row.id }, data: { readAt: new Date() } });
  return clinicItem(saved, baseUrl);
}

async function getNotification(user, id, locale, baseUrl) {
  const who = audience(user, locale);
  if (who.kind === "PATIENT") {
    const row = await prisma.notification.findFirst({ where: { id, patientId: who.patientId } });
    if (!row) throw new HttpError(404, text(locale, "Notification not found.", "বিজ্ঞপ্তি পাওয়া যায়নি।"));
    return patientItem(row, baseUrl);
  }
  const row = await prisma.clinicNotice.findFirst({ where: { id, doctorId: who.doctorId } });
  if (!row) throw new HttpError(404, text(locale, "Notification not found.", "বিজ্ঞপ্তি পাওয়া যায়নি।"));
  return clinicItem(row, baseUrl);
}

async function deleteNotification(user, id, locale) {
  const who = audience(user, locale);
  if (who.kind === "PATIENT") {
    const row = await prisma.notification.findFirst({ where: { id, patientId: who.patientId } });
    if (!row) throw new HttpError(404, text(locale, "Notification not found.", "বিজ্ঞপ্তি পাওয়া যায়নি।"));
    await prisma.notification.delete({ where: { id: row.id } });
  } else {
    const row = await prisma.clinicNotice.findFirst({ where: { id, doctorId: who.doctorId } });
    if (!row) throw new HttpError(404, text(locale, "Notification not found.", "বিজ্ঞপ্তি পাওয়া যায়নি।"));
    await prisma.clinicNotice.delete({ where: { id: row.id } });
  }
  return { message: text(locale, "Notification deleted.", "বিজ্ঞপ্তি মুছে ফেলা হয়েছে।") };
}

async function markAllRead(user, locale) {
  const who = audience(user, locale);
  if (who.kind === "PATIENT") {
    await prisma.notification.updateMany({
      where: { patientId: who.patientId, readAt: null },
      data: { readAt: new Date() },
    });
  } else {
    await prisma.clinicNotice.updateMany({
      where: { doctorId: who.doctorId, readAt: null },
      data: { readAt: new Date() },
    });
  }
  return { message: text(locale, "Notifications marked as read.", "সব বিজ্ঞপ্তি পড়া হয়েছে।") };
}

module.exports = { listNotifications, getNotification, markRead, markAllRead, deleteNotification };
