const { HttpError } = require("../../shared/http/errors");
const { publicBase } = require("../../shared/uploads");
const authService = require("../auth/auth.service");
const chamberService = require("./chambers.service");
const { parseChamberBody, parseListQuery, parseMove } = require("./chambers.validation");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function chamberId(req) {
  if (!UUID.test(req.params.id || "")) {
    throw new HttpError(404, req.locale === "bn" ? "চেম্বার পাওয়া যায়নি।" : "Chamber not found.");
  }
  return req.params.id;
}

async function reader(req) {
  const header = req.get("authorization") || "";
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  if (!match) return null;
  return authService.userFromToken(match[1], req.locale);
}

async function listChambers(req, res, next) {
  try {
    const query = parseListQuery(req.query, req.locale);
    res.json(await chamberService.listChambers(await reader(req), query));
  } catch (error) {
    next(error);
  }
}

async function getChamber(req, res, next) {
  try {
    res.json(await chamberService.getChamber(await reader(req), chamberId(req), req.locale));
  } catch (error) {
    next(error);
  }
}

async function createChamber(req, res, next) {
  try {
    const body = parseChamberBody(req.body, req.locale, false);
    const chamber = await chamberService.createChamber(req.authUser, body, req.file, req.locale, publicBase(req));
    res.status(201).json(chamber);
  } catch (error) {
    next(error);
  }
}

async function updateChamber(req, res, next) {
  try {
    const body = parseChamberBody(req.body, req.locale, true);
    res.json(
      await chamberService.updateChamber(
        req.authUser,
        chamberId(req),
        body,
        req.file,
        req.locale,
        publicBase(req),
      ),
    );
  } catch (error) {
    next(error);
  }
}

async function deleteChamber(req, res, next) {
  try {
    res.json(await chamberService.deleteChamber(req.authUser, chamberId(req), req.locale));
  } catch (error) {
    next(error);
  }
}

async function moveChamber(req, res, next) {
  try {
    const body = parseMove(req.body, req.locale);
    res.json(await chamberService.moveChamber(req.authUser, chamberId(req), body.direction, req.locale));
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listChambers,
  getChamber,
  createChamber,
  updateChamber,
  deleteChamber,
  moveChamber,
};
