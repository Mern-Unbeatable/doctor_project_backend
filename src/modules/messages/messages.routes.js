const { Router } = require("express");
const { requireAuth } = require("../auth/auth.controller");
const { clearChat, getThread, incomingCall, listMessages, sendMessage, startCall } = require("./messages.controller");

const messagesRouter = Router();

messagesRouter.get("/incoming-call", requireAuth, incomingCall);
messagesRouter.post("/call", requireAuth, startCall);
messagesRouter.get("/", requireAuth, listMessages);
messagesRouter.post("/", requireAuth, sendMessage);
messagesRouter.get("/:id", requireAuth, getThread);
messagesRouter.delete("/:id", requireAuth, clearChat);

module.exports = { messagesRouter };
