const { Router } = require("express");
const { requireAuth } = require("../auth/auth.controller");
const { uploadNamedImages } = require("../../shared/uploads");
const { createAbout, getAbout, updateAbout } = require("./about.controller");

const aboutImages = uploadNamedImages([
  { name: "image", maxCount: 1 },
  { name: "educationImage", maxCount: 1 },
  { name: "expertiseImage", maxCount: 1 },
  { name: "onlineImage", maxCount: 1 },
]);

const aboutRouter = Router();

aboutRouter.get("/", getAbout);
aboutRouter.post("/", requireAuth, aboutImages, createAbout);
aboutRouter.put("/", requireAuth, aboutImages, updateAbout);

module.exports = { aboutRouter };
