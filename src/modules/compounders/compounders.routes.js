const { Router } = require("express");
const { requireAuth } = require("../auth/auth.controller");
const {
  createCompounder,
  getCompounder,
  listCompounders,
  savePermissions,
  setCompounderStatus,
  updateCompounder,
} = require("./compounders.controller");

const compoundersRouter = Router();

compoundersRouter.get("/", requireAuth, listCompounders);
compoundersRouter.post("/", requireAuth, createCompounder);
compoundersRouter.get("/:id", requireAuth, getCompounder);
compoundersRouter.patch("/:id/permissions", requireAuth, savePermissions);
compoundersRouter.patch("/:id/status", requireAuth, setCompounderStatus);
compoundersRouter.patch("/:id", requireAuth, updateCompounder);

module.exports = { compoundersRouter };
