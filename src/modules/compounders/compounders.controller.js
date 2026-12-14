const { HttpError } = require("../../shared/http/errors");
const compounderService = require("./compounders.service");
const { parseCreate, parsePermissions, parseStatus, parseUpdate } = require("./compounders.validation");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function compounderId(req) {
  if (!UUID.test(req.params.id || "")) {
    throw new HttpError(404, req.locale === "bn" ? "কম্পাউন্ডার পাওয়া যায়নি।" : "Compounder not found.");
  }
  return req.params.id;
}

async function listCompounders(req, res, next) {
  try {
    res.json(await compounderService.listCompounders(req.authUser, req.locale));
  } catch (error) {
    next(error);
  }
}

async function getCompounder(req, res, next) {
  try {
    res.json(await compounderService.getCompounder(req.authUser, compounderId(req), req.locale));
  } catch (error) {
    next(error);
  }
}

async function createCompounder(req, res, next) {
  try {
    const body = parseCreate(req.body, req.locale);
    res.status(201).json(await compounderService.createCompounder(req.authUser, body, req.locale));
  } catch (error) {
    next(error);
  }
}

async function updateCompounder(req, res, next) {
  try {
    const body = parseUpdate(req.body, req.locale);
    res.json(await compounderService.updateCompounder(req.authUser, compounderId(req), body, req.locale));
  } catch (error) {
    next(error);
  }
}

async function savePermissions(req, res, next) {
  try {
    const body = parsePermissions(req.body, req.locale);
    res.json(await compounderService.savePermissions(req.authUser, compounderId(req), body, req.locale));
  } catch (error) {
    next(error);
  }
}

async function setCompounderStatus(req, res, next) {
  try {
    const body = parseStatus(req.body, req.locale);
    res.json(await compounderService.setCompounderStatus(req.authUser, compounderId(req), body, req.locale));
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listCompounders,
  getCompounder,
  createCompounder,
  updateCompounder,
  savePermissions,
  setCompounderStatus,
};
