const { HttpError } = require("../../shared/http/errors");
const { publicBase } = require("../../shared/uploads");
const notificationService = require("./notifications.service");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function noticeId(req) {
  if (!UUID.test(req.params.id || "")) {
    throw new HttpError(404, req.locale === "bn" ? "বিজ্ঞপ্তি পাওয়া যায়নি।" : "Notification not found.");
  }
  return req.params.id;
}

async function listNotifications(req, res, next) {
  try {
    res.json(await notificationService.listNotifications(req.authUser, req.locale, publicBase(req)));
  } catch (error) {
    next(error);
  }
}

async function getNotification(req, res, next) {
  try {
    res.json(await notificationService.getNotification(req.authUser, noticeId(req), req.locale, publicBase(req)));
  } catch (error) {
    next(error);
  }
}

async function markRead(req, res, next) {
  try {
    res.json(await notificationService.markRead(req.authUser, noticeId(req), req.locale, publicBase(req)));
  } catch (error) {
    next(error);
  }
}

async function deleteNotification(req, res, next) {
  try {
    res.json(await notificationService.deleteNotification(req.authUser, noticeId(req), req.locale));
  } catch (error) {
    next(error);
  }
}

async function markAllRead(req, res, next) {
  try {
    res.json(await notificationService.markAllRead(req.authUser, req.locale));
  } catch (error) {
    next(error);
  }
}

module.exports = { listNotifications, getNotification, markRead, markAllRead, deleteNotification };
