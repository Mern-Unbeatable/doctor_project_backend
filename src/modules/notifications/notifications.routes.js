const { Router } = require("express");
const { requireAuth } = require("../auth/auth.controller");
const { deleteNotification, getNotification, listNotifications, markAllRead, markRead } = require("./notifications.controller");

const notificationsRouter = Router();

notificationsRouter.get("/", requireAuth, listNotifications);
notificationsRouter.post("/read-all", requireAuth, markAllRead);
notificationsRouter.get("/:id", requireAuth, getNotification);
notificationsRouter.patch("/:id/read", requireAuth, markRead);
notificationsRouter.delete("/:id", requireAuth, deleteNotification);

module.exports = { notificationsRouter };
