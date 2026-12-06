const { publicBase } = require("../../shared/uploads");
const authService = require("../auth/auth.service");
const aboutService = require("./about.service");
const { parseAboutBody } = require("./about.validation");

async function reader(req) {
  const header = req.get("authorization") || "";
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  if (!match) return null;
  return authService.userFromToken(match[1], req.locale);
}

function postedFiles(req) {
  const files = req.files || {};
  return {
    image: files.image && files.image[0],
    educationImage: files.educationImage && files.educationImage[0],
    expertiseImage: files.expertiseImage && files.expertiseImage[0],
    onlineImage: files.onlineImage && files.onlineImage[0],
  };
}

async function getAbout(req, res, next) {
  try {
    res.json(await aboutService.getAbout(await reader(req), req.locale));
  } catch (error) {
    next(error);
  }
}

async function createAbout(req, res, next) {
  try {
    const body = parseAboutBody(req.body, req.locale, false);
    const page = await aboutService.createAbout(req.authUser, body, postedFiles(req), publicBase(req), req.locale);
    res.status(201).json(page);
  } catch (error) {
    next(error);
  }
}

async function updateAbout(req, res, next) {
  try {
    const body = parseAboutBody(req.body, req.locale, true);
    res.json(await aboutService.updateAbout(req.authUser, body, postedFiles(req), publicBase(req), req.locale));
  } catch (error) {
    next(error);
  }
}

module.exports = { getAbout, createAbout, updateAbout };
