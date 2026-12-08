const { AccessToken, RoomServiceClient, TrackSource } = require("livekit-server-sdk");
const { env } = require("../config/env");
const { HttpError } = require("./http/errors");

function configured() {
  return Boolean(env.LIVEKIT_URL && env.LIVEKIT_API_KEY && env.LIVEKIT_API_SECRET);
}

function httpHost() {
  return env.LIVEKIT_URL.replace(/^wss:/, "https:").replace(/^ws:/, "http:");
}

function client() {
  if (!configured()) {
    throw new HttpError(503, "Calls are not configured.");
  }
  return new RoomServiceClient(httpHost(), env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET);
}

function roomName(conversationId) {
  return `conv-${conversationId}`;
}

function sourcesFor(kind) {
  if (kind === "video") return [TrackSource.MICROPHONE, TrackSource.CAMERA];
  return [TrackSource.MICROPHONE];
}

async function ensureRoom(name, metadata) {
  const rooms = client();
  try {
    return await rooms.createRoom({
      name,
      emptyTimeout: 300,
      departureTimeout: 20,
      maxParticipants: 2,
      metadata,
    });
  } catch (error) {
    const existing = await rooms.listRooms([name]).catch(() => []);
    if (existing[0]) return existing[0];
    throw error;
  }
}

async function listCallRooms(names) {
  return client().listRooms(names && names.length ? names : undefined);
}

async function participants(name) {
  return client().listParticipants(name);
}

async function joinToken({ identity, name, room, kind }) {
  const token = new AccessToken(env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET, {
    identity,
    name,
    ttl: "1h",
  });
  token.addGrant({
    roomJoin: true,
    room,
    canPublish: true,
    canSubscribe: true,
    canPublishSources: sourcesFor(kind),
  });
  return token.toJwt();
}

module.exports = {
  configured,
  roomName,
  ensureRoom,
  listCallRooms,
  participants,
  joinToken,
  liveKitUrl: () => env.LIVEKIT_URL,
};
