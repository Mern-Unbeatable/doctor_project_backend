const { HttpError } = require("../../shared/http/errors");
const { publicBase } = require("../../shared/uploads");
const expertiseService = require("./expertise.service");
const { parseExpertiseBody, parseListQuery } = require("./expertise.validation");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function expertiseId(req) {
  if (!UUID.test(req.params.id || "")) {
    throw new HttpError(404, req.locale === "bn" ? "দক্ষতা পাওয়া যায়নি।" : "Expertise not found.");
  }
  return req.params.id;
}

async function listExpertise(req, res, next) {
  try {
    const query = parseListQuery(req.query, req.locale);
    res.json(await expertiseService.listExpertise(query));
  } catch (error) {
    next(error);
  }
}

async function getExpertise(req, res, next) {
  try {
    res.json(await expertiseService.getExpertise(req.params.id, req.locale));
  } catch (error) {
    next(error);
  }
}

function postedFiles(req) {
  const files = req.files || {};
  return {
    image: files.image && files.image[0],
    sectionImages: files.sectionImage || [],
  };
}

async function createExpertise(req, res, next) {
  try {
    const body = parseExpertiseBody(req.body, req.locale, false);
    const area = await expertiseService.createExpertise(
      req.authUser,
      body,
      postedFiles(req),
      publicBase(req),
      req.locale,
    );
    res.status(201).json(area);
  } catch (error) {
    next(error);
  }
}

async function updateExpertise(req, res, next) {
  try {
    const body = parseExpertiseBody(req.body, req.locale, true);
    res.json(
      await expertiseService.updateExpertise(
        req.authUser,
        expertiseId(req),
        body,
        postedFiles(req),
        publicBase(req),
        req.locale,
      ),
    );
  } catch (error) {
    next(error);
  }
}

async function deleteExpertise(req, res, next) {
  try {
    res.json(await expertiseService.deleteExpertise(req.authUser, expertiseId(req), req.locale));
  } catch (error) {
    next(error);
  }
}

module.exports = { listExpertise, getExpertise, createExpertise, updateExpertise, deleteExpertise };
