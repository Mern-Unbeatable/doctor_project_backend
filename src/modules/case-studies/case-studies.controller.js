const { HttpError } = require("../../shared/http/errors");
const { publicBase } = require("../../shared/uploads");
const caseStudyService = require("./case-studies.service");
const { parseCaseStudyBody, parseListQuery } = require("./case-studies.validation");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function caseStudyId(req) {
  if (!UUID.test(req.params.id || "")) {
    throw new HttpError(404, req.locale === "bn" ? "কেস স্টাডি পাওয়া যায়নি।" : "Case study not found.");
  }
  return req.params.id;
}

function postedFiles(req) {
  const files = req.files || {};
  return {
    image: files.image && files.image[0],
    treatmentImage: files.treatmentImage && files.treatmentImage[0],
  };
}

async function listCaseStudies(req, res, next) {
  try {
    const query = parseListQuery(req.query, req.locale);
    res.json(await caseStudyService.listCaseStudies(query));
  } catch (error) {
    next(error);
  }
}

async function getCaseStudy(req, res, next) {
  try {
    res.json(await caseStudyService.getCaseStudy(req.params.id, req.locale));
  } catch (error) {
    next(error);
  }
}

async function createCaseStudy(req, res, next) {
  try {
    const body = parseCaseStudyBody(req.body, req.locale, false);
    const row = await caseStudyService.createCaseStudy(
      req.authUser,
      body,
      postedFiles(req),
      publicBase(req),
      req.locale,
    );
    res.status(201).json(row);
  } catch (error) {
    next(error);
  }
}

async function updateCaseStudy(req, res, next) {
  try {
    const body = parseCaseStudyBody(req.body, req.locale, true);
    res.json(
      await caseStudyService.updateCaseStudy(
        req.authUser,
        caseStudyId(req),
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

async function deleteCaseStudy(req, res, next) {
  try {
    res.json(await caseStudyService.deleteCaseStudy(req.authUser, caseStudyId(req), req.locale));
  } catch (error) {
    next(error);
  }
}

module.exports = { listCaseStudies, getCaseStudy, createCaseStudy, updateCaseStudy, deleteCaseStudy };
