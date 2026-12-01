const { Router } = require("express");
const { requireAuth } = require("../auth/auth.controller");
const { uploadImage } = require("../../shared/uploads");
const {
  createChamber,
  deleteChamber,
  getChamber,
  listChambers,
  moveChamber,
  updateChamber,
} = require("./chambers.controller");

const chambersRouter = Router();

chambersRouter.get("/", listChambers);
chambersRouter.post("/", requireAuth, uploadImage("image"), createChamber);
chambersRouter.patch("/:id/move", requireAuth, moveChamber);
chambersRouter.get("/:id", getChamber);
chambersRouter.patch("/:id", requireAuth, uploadImage("image"), updateChamber);
chambersRouter.delete("/:id", requireAuth, deleteChamber);

module.exports = { chambersRouter };
