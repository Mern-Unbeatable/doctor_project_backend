const { Router } = require("express");
const { requireAuth } = require("../auth/auth.controller");
const {
  createPatient,
  deletePatient,
  exportPatients,
  getPatient,
  listPatients,
  updatePatient,
} = require("./patients.controller");

const patientsRouter = Router();

patientsRouter.get("/", requireAuth, listPatients);
patientsRouter.get("/export", requireAuth, exportPatients);
patientsRouter.post("/", requireAuth, createPatient);
patientsRouter.get("/:id", requireAuth, getPatient);
patientsRouter.patch("/:id", requireAuth, updatePatient);
patientsRouter.delete("/:id", requireAuth, deletePatient);

module.exports = { patientsRouter };
