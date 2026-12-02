const authService = require("../auth/auth.service");
const settingsService = require("./settings.service");
const { parseSettings } = require("./settings.validation");

async function reader(req) {
  const header = req.get("authorization") || "";
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  if (!match) return null;
  return authService.userFromToken(match[1], req.locale);
}

async function getSettings(req, res, next) {
  try {
    res.json(await settingsService.getSettings(await reader(req), req.locale));
  } catch (error) {
    next(error);
  }
}

async function createSettings(req, res, next) {
  try {
    const body = parseSettings(req.body, req.locale);
    res.status(201).json(await settingsService.createSettings(req.authUser, body, req.locale));
  } catch (error) {
    next(error);
  }
}

async function saveSettings(req, res, next) {
  try {
    const body = parseSettings(req.body, req.locale, true);
    res.json(await settingsService.saveSettings(req.authUser, body, req.locale));
  } catch (error) {
    next(error);
  }
}

module.exports = { getSettings, createSettings, saveSettings };
