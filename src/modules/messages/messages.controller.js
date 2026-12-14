const { HttpError } = require("../../shared/http/errors");
const messageService = require("./messages.service");
const { parseCall, parseCallCard, parseListQuery, parseSend } = require("./messages.validation");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function conversationId(req) {
  if (!UUID.test(req.params.id || "")) {
    throw new HttpError(404, req.locale === "bn" ? "কথোপকথন পাওয়া যায়নি।" : "Conversation not found.");
  }
  return req.params.id;
}

async function listMessages(req, res, next) {
  try {
    const query = parseListQuery(req.query, req.locale);
    res.json(await messageService.listMessages(req.authUser, query, req.locale));
  } catch (error) {
    next(error);
  }
}

async function getThread(req, res, next) {
  try {
    res.json(await messageService.getThread(req.authUser, conversationId(req), req.locale));
  } catch (error) {
    next(error);
  }
}

async function sendMessage(req, res, next) {
  try {
    const body = parseSend(req.body, req.locale);
    const row = await messageService.sendMessage(req.authUser, body, req.locale);
    res.status(201).json(row);
  } catch (error) {
    next(error);
  }
}

async function saveCallCard(req, res, next) {
  try {
    const body = parseCallCard(req.body, req.locale);
    const row = await messageService.saveCallCard(req.authUser, body, req.locale);
    res.status(201).json(row);
  } catch (error) {
    next(error);
  }
}

async function clearChat(req, res, next) {
  try {
    res.json(await messageService.clearChat(req.authUser, conversationId(req), req.locale));
  } catch (error) {
    next(error);
  }
}

async function startCall(req, res, next) {
  try {
    const body = parseCall(req.body, req.locale);
    res.json(await messageService.startCall(req.authUser, body, req.locale));
  } catch (error) {
    next(error);
  }
}

async function incomingCall(req, res, next) {
  try {
    res.json(await messageService.incomingCall(req.authUser, req.locale));
  } catch (error) {
    next(error);
  }
}

module.exports = { listMessages, getThread, sendMessage, saveCallCard, clearChat, startCall, incomingCall };
