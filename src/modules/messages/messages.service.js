const { prisma } = require("../../shared/lib/prisma");
const { HttpError } = require("../../shared/http/errors");
const livekit = require("../../shared/livekit");
const { emitToUser } = require("../../shared/realtime");
const { grantedDoctorId } = require("../../shared/constants/permissions");
const { clinicMessage, patientMessage } = require("../../shared/notices");

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

function text(locale, en, bn) {
  return locale === "bn" ? bn : en;
}

function dhaka(value) {
  return new Date(new Date(value).getTime() + DHAKA_OFFSET_MS);
}

function clockText(value) {
  const date = dhaka(value);
  let hours = date.getUTCHours();
  const minutes = String(date.getUTCMinutes()).padStart(2, "0");
  const suffix = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}, ${date.getUTCFullYear()}, ${hours}.${minutes} ${suffix}`;
}

function dayText(value) {
  const date = dhaka(value);
  return `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`;
}

function initials(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function callLabel(mode) {
  if (mode === "VIDEO" || mode === "video") return "Video call";
  if (mode === "AUDIO" || mode === "audio") return "Audio call";
  return "";
}

function presentCall(row) {
  if (!row.callMode) return null;
  return {
    mode: row.callMode === "VIDEO" ? "video" : "audio",
    durationSec: row.callDurationSec ?? 0,
  };
}

function preview(row, mine) {
  const body = callLabel(row.callMode) || row.body;
  const line = mine ? `You: ${body}` : body;
  return line.length > 80 ? `${line.slice(0, 77)}...` : line;
}

async function actor(user, locale) {
  if (user && user.role === "DOCTOR" && user.doctorProfile) {
    return { kind: "DOCTOR", userId: user.id, doctorId: user.id, name: user.doctorProfile.fullName };
  }
  if (user && user.role === "PATIENT" && user.patientRecord) {
    return {
      kind: "PATIENT",
      userId: user.id,
      patientId: user.patientRecord.id,
      doctorId: user.patientRecord.doctorId,
      name: user.patientRecord.fullName,
    };
  }
  if (user && user.role === "COMPOUNDER" && user.compounderProfile) {
    const doctorId = await grantedDoctorId(user, "MESSAGES");
    if (doctorId) {
      return {
        kind: "STAFF",
        userId: user.id,
        doctorId,
        name: user.compounderProfile.fullName,
      };
    }
  }
  throw new HttpError(403, text(locale, "You cannot open messages.", "আপনি বার্তা দেখতে পারবেন না।"));
}

const messageInclude = {
  sender: {
    select: {
      id: true,
      doctorProfile: { select: { fullName: true } },
      patientRecord: { select: { fullName: true } },
      compounderProfile: { select: { fullName: true } },
    },
  },
};

function presentMessage(row, userId) {
  const senderName =
    row.sender.doctorProfile?.fullName ||
    row.sender.patientRecord?.fullName ||
    row.sender.compounderProfile?.fullName ||
    "";
  return {
    id: row.id,
    body: row.body,
    call: presentCall(row),
    mine: row.senderId === userId,
    senderName,
    createdAt: row.createdAt,
    createdAtText: clockText(row.createdAt),
  };
}

async function findConversation(actorInfo, ids) {
  if (actorInfo.kind === "PATIENT") {
    return prisma.conversation.findUnique({
      where: { patientId: actorInfo.patientId },
      include: { patient: true, doctor: true },
    });
  }
  if (ids.conversationId) {
    return prisma.conversation.findFirst({
      where: { id: ids.conversationId, doctorId: actorInfo.doctorId },
      include: { patient: true, doctor: true },
    });
  }
  if (ids.patientId) {
    return prisma.conversation.findFirst({
      where: { patientId: ids.patientId, doctorId: actorInfo.doctorId },
      include: { patient: true, doctor: true },
    });
  }
  return null;
}

async function ensureConversation(actorInfo, ids, locale) {
  const existing = await findConversation(actorInfo, ids);
  if (existing) return existing;
  if (actorInfo.kind === "PATIENT") {
    return prisma.conversation.create({
      data: { doctorId: actorInfo.doctorId, patientId: actorInfo.patientId },
      include: { patient: true, doctor: true },
    });
  }
  if (ids.conversationId && !ids.patientId) {
    throw new HttpError(404, text(locale, "Conversation not found.", "কথোপকথন পাওয়া যায়নি।"));
  }
  if (!ids.patientId) {
    throw new HttpError(400, text(locale, "Choose a patient.", "একজন রোগী বেছে নিন।"));
  }
  const patient = await prisma.patient.findFirst({
    where: { id: ids.patientId, doctorId: actorInfo.doctorId },
    select: { id: true },
  });
  if (!patient) throw new HttpError(404, text(locale, "Patient not found.", "রোগী পাওয়া যায়নি।"));
  return prisma.conversation.create({
    data: { doctorId: actorInfo.doctorId, patientId: patient.id },
    include: { patient: true, doctor: true },
  });
}

async function requireConversation(actorInfo, ids, locale) {
  const row = await findConversation(actorInfo, ids);
  if (!row || (ids.conversationId && row.id !== ids.conversationId)) {
    throw new HttpError(404, text(locale, "Conversation not found.", "কথোপকথন পাওয়া যায়নি।"));
  }
  return row;
}

async function markRead(conversationId, userId) {
  await prisma.message.updateMany({
    where: { conversationId, senderId: { not: userId }, readAt: null },
    data: { readAt: new Date() },
  });
}

async function threadMessages(conversationId, userId) {
  const rows = await prisma.message.findMany({
    where: { conversationId },
    include: messageInclude,
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return rows.reverse().map((row) => presentMessage(row, userId));
}

function doctorThread(conversation, messages) {
  return {
    conversationId: conversation.id,
    patientId: conversation.patientId,
    patientName: conversation.patient.fullName,
    phone: conversation.patient.phone || "",
    initials: initials(conversation.patient.fullName),
    messages,
  };
}

async function listMessages(user, query, locale) {
  const actorInfo = await actor(user, locale);
  if (actorInfo.kind === "PATIENT") return patientThread(user, locale);
  const where = {
    doctorId: actorInfo.doctorId,
    messages: { some: {} },
  };
  if (query.search) {
    where.patient = {
      OR: [
        { fullName: { contains: query.search, mode: "insensitive" } },
        { phone: { contains: query.search, mode: "insensitive" } },
      ],
    };
  }
  const rows = await prisma.conversation.findMany({
    where,
    include: {
      patient: { select: { id: true, fullName: true, phone: true } },
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { body: true, senderId: true, createdAt: true, callMode: true },
      },
    },
    take: 50,
  });
  const items = rows
    .map((row) => {
      const last = row.messages[0];
      return {
        conversationId: row.id,
        patientId: row.patient.id,
        patientName: row.patient.fullName,
        phone: row.patient.phone || "",
        initials: initials(row.patient.fullName),
        lastMessage: last ? preview(last, last.senderId === user.id) : "",
        lastMessageAt: last ? last.createdAt : row.updatedAt,
        lastMessageAtText: last ? dayText(last.createdAt) : "",
      };
    })
    .sort((a, b) => new Date(b.lastMessageAt) - new Date(a.lastMessageAt));
  return { items };
}

async function patientThread(user, locale) {
  const actorInfo = await actor(user, locale);
  const doctor = await prisma.doctorProfile.findUnique({
    where: { id: actorInfo.doctorId },
    select: { fullName: true, availableForCall: true },
  });
  const conversation = await findConversation(actorInfo, {});
  if (conversation) await markRead(conversation.id, user.id);
  return {
    conversationId: conversation ? conversation.id : null,
    doctorName: doctor ? doctor.fullName : "",
    availableForCall: doctor ? doctor.availableForCall : false,
    messages: conversation ? await threadMessages(conversation.id, user.id) : [],
  };
}

async function getThread(user, conversationId, locale) {
  const actorInfo = await actor(user, locale);
  const conversation = await requireConversation(actorInfo, { conversationId }, locale);
  await markRead(conversation.id, user.id);
  if (actorInfo.kind === "PATIENT") {
    return {
      conversationId: conversation.id,
      doctorName: conversation.doctor.fullName,
      availableForCall: conversation.doctor.availableForCall,
      messages: await threadMessages(conversation.id, user.id),
    };
  }
  return doctorThread(conversation, await threadMessages(conversation.id, user.id));
}

async function clearChat(user, conversationId, locale) {
  const actorInfo = await actor(user, locale);
  if (actorInfo.kind !== "DOCTOR") {
    throw new HttpError(403, text(locale, "You cannot clear this chat.", "আপনি এই চ্যাট মুছতে পারবেন না।"));
  }
  const conversation = await requireConversation(actorInfo, { conversationId }, locale);
  await prisma.message.deleteMany({ where: { conversationId: conversation.id } });
  await emitConversation(conversation, "chat-cleared", { conversationId: conversation.id });
  return { message: text(locale, "Chat cleared.", "চ্যাট মুছে ফেলা হয়েছে।") };
}

async function sendMessage(user, body, locale) {
  const actorInfo = await actor(user, locale);
  const conversation = await ensureConversation(
    actorInfo,
    { conversationId: body.conversationId, patientId: body.patientId },
    locale,
  );
  const row = await prisma.message.create({
    data: { conversationId: conversation.id, senderId: user.id, body: body.body },
    include: messageInclude,
  });
  await publishMessage(conversation, row);
  if (actorInfo.kind === "PATIENT") {
    await clinicMessage({
      doctorId: conversation.doctorId,
      patientId: conversation.patientId,
      phone: user.phone || conversation.patient.phone || "",
      conversationId: conversation.id,
      body: row.body,
    });
  } else {
    await patientMessage(conversation.patientId, row.body);
  }
  return {
    conversationId: conversation.id,
    message: presentMessage(row, user.id),
  };
}

async function saveCallCard(user, body, locale) {
  const actorInfo = await actor(user, locale);
  const conversation = await ensureConversation(
    actorInfo,
    { conversationId: body.conversationId, patientId: body.patientId },
    locale,
  );
  const row = await prisma.message.create({
    data: {
      conversationId: conversation.id,
      senderId: user.id,
      body: "",
      callMode: body.mode === "video" ? "VIDEO" : "AUDIO",
      callDurationSec: body.durationSec,
    },
    include: messageInclude,
  });
  await publishMessage(conversation, row);
  return {
    conversationId: conversation.id,
    message: presentMessage(row, user.id),
  };
}

async function emitConversation(conversation, event, payload) {
  const ids = new Set([conversation.doctorId, conversation.patient.userId].filter(Boolean));
  const staff = await prisma.compounderPermission.findMany({
    where: {
      area: "MESSAGES",
      allowed: true,
      compounder: { doctorId: conversation.doctorId, status: "ACTIVE", user: { isActive: true } },
    },
    select: { compounderId: true },
  });
  for (const row of staff) ids.add(row.compounderId);
  for (const id of ids) emitToUser(id, event, payload);
}

async function publishMessage(conversation, row) {
  const shown = presentMessage(row, row.senderId);
  const payload = {
    conversationId: conversation.id,
    patientId: conversation.patientId,
    patientName: conversation.patient.fullName,
    phone: conversation.patient.phone || "",
    initials: initials(conversation.patient.fullName),
    message: {
      id: shown.id,
      body: shown.body,
      call: shown.call,
      senderId: row.senderId,
      senderName: shown.senderName,
      createdAt: shown.createdAt,
      createdAtText: shown.createdAtText,
    },
  };
  await emitConversation(conversation, "message", payload);
}

function kindFromRoom(room, fallback) {
  try {
    const metadata = JSON.parse(room.metadata || "{}");
    if (metadata.kind === "audio" || metadata.kind === "video") return metadata.kind;
  } catch {
    // A room without metadata still uses the requested kind.
  }
  return fallback;
}

function callFailed(error, locale) {
  if (error instanceof HttpError) throw error;
  throw new HttpError(502, text(locale, "The call could not be started.", "কল শুরু করা যায়নি।"));
}

async function startCall(user, body, locale) {
  if (user && user.role === "COMPOUNDER") {
    throw new HttpError(403, text(locale, "You cannot start a call.", "আপনি কল শুরু করতে পারবেন না।"));
  }
  const actorInfo = await actor(user, locale);
  let conversation = await findConversation(actorInfo, {
    conversationId: body.conversationId,
    patientId: body.patientId,
  });
  if (actorInfo.kind === "PATIENT" && conversation && body.conversationId && conversation.id !== body.conversationId) {
    throw new HttpError(404, text(locale, "Conversation not found.", "কথোপকথন পাওয়া যায়নি।"));
  }
  if (!conversation && actorInfo.kind === "PATIENT") {
    const doctor = await prisma.doctorProfile.findUnique({
      where: { id: actorInfo.doctorId },
      select: { availableForCall: true },
    });
    if (!doctor || !doctor.availableForCall) {
      throw new HttpError(403, text(locale, "The doctor is not available for a call.", "ডাক্তার এখন কলের জন্য উপলব্ধ নন।"));
    }
  }
  if (!conversation) {
    conversation = await ensureConversation(
      actorInfo,
      { conversationId: body.conversationId, patientId: body.patientId },
      locale,
    );
  }
  const name = livekit.roomName(conversation.id);
  let room;
  let createdRoom = false;
  try {
    const rooms = await livekit.listCallRooms([name]);
    room = rooms.find((item) => item.name === name);
  } catch (error) {
    callFailed(error, locale);
  }
  if (!room && actorInfo.kind === "PATIENT" && !conversation.doctor.availableForCall) {
    throw new HttpError(403, text(locale, "The doctor is not available for a call.", "ডাক্তার এখন কলের জন্য উপলব্ধ নন।"));
  }
  const kind = room ? kindFromRoom(room, body.kind) : body.kind;
  if (!room) {
    try {
      room = await livekit.ensureRoom(
        name,
        JSON.stringify({ conversationId: conversation.id, kind, callerName: actorInfo.name }),
      );
      createdRoom = true;
    } catch (error) {
      callFailed(error, locale);
    }
  }
  let token;
  try {
    token = await livekit.joinToken({
      identity: user.id,
      name: actorInfo.name,
      room: name,
      kind,
    });
  } catch (error) {
    callFailed(error, locale);
  }
  if (createdRoom) {
    const otherId = actorInfo.kind === "DOCTOR" ? conversation.patient.userId : conversation.doctorId;
    emitToUser(otherId, "incoming-call", {
      conversationId: conversation.id,
      room: name,
      kind,
      callerName: actorInfo.name,
    });
  }
  return {
    conversationId: conversation.id,
    room: name,
    kind,
    url: livekit.liveKitUrl(),
    token,
  };
}

async function incomingCall(user, locale) {
  if (user && user.role === "COMPOUNDER") {
    throw new HttpError(403, text(locale, "You cannot open calls.", "আপনি কল দেখতে পারবেন না।"));
  }
  const actorInfo = await actor(user, locale);
  const allowedIds =
    actorInfo.kind === "PATIENT"
      ? [await findConversation(actorInfo, {})].filter(Boolean).map((row) => row.id)
      : (
          await prisma.conversation.findMany({
            where: { doctorId: actorInfo.doctorId },
            select: { id: true },
          })
        ).map((row) => row.id);
  if (!allowedIds.length) return { incoming: null };
  let rooms;
  try {
    rooms = await livekit.listCallRooms(allowedIds.map((id) => livekit.roomName(id)));
  } catch (error) {
    callFailed(error, locale);
  }
  const allowed = new Set(allowedIds);
  for (const room of rooms) {
    if (!room.name || !room.name.startsWith("conv-")) continue;
    const conversationId = room.name.slice("conv-".length);
    if (!allowed.has(conversationId)) continue;
    let people = [];
    try {
      people = await livekit.participants(room.name);
    } catch {
      continue;
    }
    if (people.some((person) => person.identity === user.id)) continue;
    let callerName = "";
    let kind = "audio";
    try {
      const metadata = JSON.parse(room.metadata || "{}");
      callerName = metadata.callerName || "";
      if (metadata.kind === "video" || metadata.kind === "audio") kind = metadata.kind;
    } catch {
      callerName = "";
    }
    return { incoming: { conversationId, room: room.name, kind, callerName } };
  }
  return { incoming: null };
}

module.exports = { listMessages, getThread, sendMessage, saveCallCard, clearChat, startCall, incomingCall };
