const { Server } = require("socket.io");
const { env } = require("../config/env");
const authService = require("../modules/auth/auth.service");
const { grantedDoctorId } = require("./constants/permissions");

let io;

function attach(server) {
  io = new Server(server, {
    cors: {
      origin: env.CORS_ORIGIN,
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const header = socket.handshake.headers.authorization || "";
      const bearer = /^Bearer\s+(\S+)$/i.exec(header);
      const token = socket.handshake.auth?.token || (bearer && bearer[1]) || "";
      const user = await authService.userFromToken(token, "en");
      if (user.role === "COMPOUNDER") {
        const doctorId = await grantedDoctorId(user, "MESSAGES");
        if (!doctorId) {
          next(new Error("You cannot open messages."));
          return;
        }
      } else if (user.role !== "DOCTOR" && user.role !== "PATIENT") {
        next(new Error("You cannot open messages."));
        return;
      }
      if (user.role === "PATIENT" && !user.patientRecord) {
        next(new Error("You do not have a patient record."));
        return;
      }
      socket.user = { id: user.id, role: user.role };
      next();
    } catch (error) {
      next(new Error(error.message || "Sign in required."));
    }
  });

  io.on("connection", (socket) => {
    socket.join(roomFor(socket.user.id));
    socket.emit("ready", { userId: socket.user.id, role: socket.user.role });
  });
}

function roomFor(userId) {
  return `user:${userId}`;
}

function emitToUser(userId, event, payload) {
  if (!io || !userId) return;
  io.to(roomFor(userId)).emit(event, payload);
}

module.exports = { attach, emitToUser };
