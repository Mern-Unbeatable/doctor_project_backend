const { HttpError } = require("../../shared/http/errors");
const collectionService = require("./collections.service");
const { parseCollectionBody, parseListQuery, parseLookupQuery } = require("./collections.validation");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function collectionId(req) {
  if (!UUID.test(req.params.id || "")) {
    throw new HttpError(404, req.locale === "bn" ? "কালেকশন পাওয়া যায়নি।" : "Collection not found.");
  }
  return req.params.id;
}

async function lookupPatient(req, res, next) {
  try {
    const query = parseLookupQuery(req.query, req.locale);
    res.json(await collectionService.lookupPatient(req.authUser, query, req.locale));
  } catch (error) {
    next(error);
  }
}

async function listCollections(req, res, next) {
  try {
    const query = parseListQuery(req.query, req.locale);
    res.json(await collectionService.listCollections(req.authUser, query, req.locale));
  } catch (error) {
    next(error);
  }
}

async function createCollection(req, res, next) {
  try {
    const body = parseCollectionBody(req.body, req.locale);
    const row = await collectionService.createCollection(req.authUser, body, req.locale);
    res.status(201).json(row);
  } catch (error) {
    next(error);
  }
}

async function updateCollection(req, res, next) {
  try {
    const body = parseCollectionBody(req.body, req.locale);
    const row = await collectionService.updateCollection(req.authUser, collectionId(req), body, req.locale);
    res.json(row);
  } catch (error) {
    next(error);
  }
}

async function deleteCollection(req, res, next) {
  try {
    res.json(await collectionService.deleteCollection(req.authUser, collectionId(req), req.locale));
  } catch (error) {
    next(error);
  }
}

module.exports = { lookupPatient, listCollections, createCollection, updateCollection, deleteCollection };
