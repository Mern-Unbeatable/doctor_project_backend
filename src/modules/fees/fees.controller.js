const { HttpError } = require("../../shared/http/errors");
const authService = require("../auth/auth.service");
const feeService = require("./fees.service");
const { parseFeeBody, parseListQuery } = require("./fees.validation");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function feeId(req) {
  if (!UUID.test(req.params.id || "")) {
    throw new HttpError(404, req.locale === "bn" ? "ফি পাওয়া যায়নি।" : "Fee not found.");
  }
  return req.params.id;
}

async function reader(req) {
  const header = req.get("authorization") || "";
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  if (!match) return null;
  return authService.userFromToken(match[1], req.locale);
}

async function listFees(req, res, next) {
  try {
    const query = parseListQuery(req.query, req.locale);
    res.json(await feeService.listFees(query, await reader(req)));
  } catch (error) {
    next(error);
  }
}

async function getFee(req, res, next) {
  try {
    res.json(await feeService.getFee(feeId(req), await reader(req), req.locale));
  } catch (error) {
    next(error);
  }
}

async function createFee(req, res, next) {
  try {
    const body = parseFeeBody(req.body, req.locale, false);
    res.status(201).json(await feeService.createFee(req.authUser, body, req.locale));
  } catch (error) {
    next(error);
  }
}

async function updateFee(req, res, next) {
  try {
    const body = parseFeeBody(req.body, req.locale, true);
    res.json(await feeService.updateFee(req.authUser, feeId(req), body, req.locale));
  } catch (error) {
    next(error);
  }
}

async function deleteFee(req, res, next) {
  try {
    res.json(await feeService.deleteFee(req.authUser, feeId(req), req.locale));
  } catch (error) {
    next(error);
  }
}

module.exports = { listFees, getFee, createFee, updateFee, deleteFee };
