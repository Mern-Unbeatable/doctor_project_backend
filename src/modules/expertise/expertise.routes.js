const { Router } = require("express");
const { requireAuth } = require("../auth/auth.controller");
const { uploadNamedImages } = require("../../shared/uploads");
const {
  createExpertise,
  deleteExpertise,
  getExpertise,
  listExpertise,
  updateExpertise,
} = require("./expertise.controller");

const expertiseImages = uploadNamedImages([
  { name: "image", maxCount: 1 },
  { name: "sectionImage", maxCount: 30 },
]);

const expertiseRouter = Router();

expertiseRouter.get("/", listExpertise);
expertiseRouter.post("/", requireAuth, expertiseImages, createExpertise);
expertiseRouter.get("/:id", getExpertise);
expertiseRouter.patch("/:id", requireAuth, expertiseImages, updateExpertise);
expertiseRouter.delete("/:id", requireAuth, deleteExpertise);

module.exports = { expertiseRouter };
