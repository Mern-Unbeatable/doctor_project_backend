const { Router } = require("express");
const { requireAuth } = require("../auth/auth.controller");
const { uploadNamedImages } = require("../../shared/uploads");
const {
  createCaseStudy,
  deleteCaseStudy,
  getCaseStudy,
  listCaseStudies,
  updateCaseStudy,
} = require("./case-studies.controller");

const caseStudyImages = uploadNamedImages([
  { name: "image", maxCount: 1 },
  { name: "treatmentImage", maxCount: 1 },
]);

const caseStudiesRouter = Router();

caseStudiesRouter.get("/", listCaseStudies);
caseStudiesRouter.post("/", requireAuth, caseStudyImages, createCaseStudy);
caseStudiesRouter.get("/:id", getCaseStudy);
caseStudiesRouter.patch("/:id", requireAuth, caseStudyImages, updateCaseStudy);
caseStudiesRouter.delete("/:id", requireAuth, deleteCaseStudy);

module.exports = { caseStudiesRouter };
