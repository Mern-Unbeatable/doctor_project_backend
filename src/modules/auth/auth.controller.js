const { HttpError } = require("../../shared/http/errors");
const authService = require("./auth.service");
const { parseLogin, parsePhone, parseProfile } = require("./auth.validation");

async function sendOtp(req, res, next) {
  try {
    const body = parsePhone(req.body, req.locale);
    res.json(await authService.sendOtp({ phone: body.phone, locale: req.locale }));
  } catch (error) {
    next(error);
  }
}

async function login(req, res, next) {
  try {
    const body = parseLogin(req.body, req.locale);
    const result = await authService.login({
      phone: body.phone,
      otp: body.otp,
      locale: req.locale,
      userAgent: req.get("user-agent"),
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
}

async function requireAuth(req, _res, next) {
  try {
    const header = req.get("authorization") || "";
    const match = /^Bearer\s+(\S+)$/i.exec(header);
    if (!match) {
      throw new HttpError(401, req.locale === "bn" ? "আবার লগইন করুন।" : "Sign in required.");
    }
    req.authToken = match[1];
    req.authUser = await authService.userFromToken(match[1], req.locale);
    next();
  } catch (error) {
    next(error);
  }
}

function getProfile(req, res, next) {
  try {
    res.json(authService.serializeProfile(req.authUser, req.locale));
  } catch (error) {
    next(error);
  }
}

async function updateProfile(req, res, next) {
  try {
    const body = parseProfile(req.authUser.role, req.body, req.locale);
    const profile = await authService.updateProfile(req.authUser, body, req.locale);
    res.json(profile);
  } catch (error) {
    next(error);
  }
}

async function logout(req, res, next) {
  try {
    res.json(await authService.logout(req.authToken, req.locale));
  } catch (error) {
    next(error);
  }
}

module.exports = { sendOtp, login, logout, requireAuth, getProfile, updateProfile };
