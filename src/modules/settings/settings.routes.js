const { Router } = require("express");
const { requireAuth } = require("../auth/auth.controller");
const { createSettings, getSettings, saveSettings } = require("./settings.controller");

const settingsRouter = Router();

settingsRouter.get("/", getSettings);
settingsRouter.post("/", requireAuth, createSettings);
settingsRouter.put("/", requireAuth, saveSettings);

module.exports = { settingsRouter };
