const { Router } = require("express");
const { requireAuth } = require("../auth/auth.controller");
const { uploadImages } = require("../../shared/uploads");
const {
  createService,
  deleteService,
  getService,
  listServices,
  updateService,
} = require("./services.controller");

const servicesRouter = Router();
const images = uploadImages(["image", "audienceImage", "whyImage"]);

servicesRouter.get("/", listServices);
servicesRouter.post("/", requireAuth, images, createService);
servicesRouter.get("/:id", getService);
servicesRouter.patch("/:id", requireAuth, images, updateService);
servicesRouter.delete("/:id", requireAuth, deleteService);

module.exports = { servicesRouter };
