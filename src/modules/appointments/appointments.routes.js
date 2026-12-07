const { Router } = require("express");
const { requireAuth } = require("../auth/auth.controller");
const {
  createAppointment,
  deleteAppointment,
  getAppointment,
  listAppointments,
  slots,
  updateAppointment,
} = require("./appointments.controller");

const appointmentsRouter = Router();

appointmentsRouter.get("/slots", slots);
appointmentsRouter.get("/", requireAuth, listAppointments);
appointmentsRouter.post("/", createAppointment);
appointmentsRouter.get("/:id", requireAuth, getAppointment);
appointmentsRouter.patch("/:id", requireAuth, updateAppointment);
appointmentsRouter.delete("/:id", requireAuth, deleteAppointment);

module.exports = { appointmentsRouter };
