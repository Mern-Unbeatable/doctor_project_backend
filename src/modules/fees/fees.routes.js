const { Router } = require("express");
const { requireAuth } = require("../auth/auth.controller");
const { createFee, deleteFee, getFee, listFees, updateFee } = require("./fees.controller");

const feesRouter = Router();

feesRouter.get("/", listFees);
feesRouter.get("/:id", getFee);
feesRouter.post("/", requireAuth, createFee);
feesRouter.patch("/:id", requireAuth, updateFee);
feesRouter.delete("/:id", requireAuth, deleteFee);

module.exports = { feesRouter };
