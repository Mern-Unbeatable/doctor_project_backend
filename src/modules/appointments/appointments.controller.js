const { HttpError } = require("../../shared/http/errors");
const authService = require("../auth/auth.service");
const appointmentService = require("./appointments.service");
const { parseClinicBody, parseListQuery, parsePublicBody, parseSlotsQuery } = require("./appointments.validation");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function appointmentId(req) {
  if (!UUID.test(req.params.id || "")) {
    throw new HttpError(404, req.locale === "bn" ? "অ্যাপয়েন্টমেন্ট পাওয়া যায়নি।" : "Appointment not found.");
  }
  return req.params.id;
}

async function reader(req) {
  const header = req.get("authorization") || "";
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  if (!match) return null;
  return authService.userFromToken(match[1], req.locale);
}

function isStaff(user) {
  return Boolean(user && (user.role === "DOCTOR" || user.role === "COMPOUNDER"));
}

async function listAppointments(req, res, next) {
  try {
    const query = parseListQuery(req.query, req.locale);
    res.json(await appointmentService.listAppointments(req.authUser, query, req.locale));
  } catch (error) {
    next(error);
  }
}

async function getAppointment(req, res, next) {
  try {
    res.json(await appointmentService.getAppointment(req.authUser, appointmentId(req), req.locale));
  } catch (error) {
    next(error);
  }
}

async function slots(req, res, next) {
  try {
    const query = parseSlotsQuery(req.query, req.locale);
    res.json(await appointmentService.slots(query, req.locale));
  } catch (error) {
    next(error);
  }
}

async function createAppointment(req, res, next) {
  try {
    const user = await reader(req);
    const clinic = isStaff(user);
    const body = clinic ? parseClinicBody(req.body, req.locale, false) : parsePublicBody(req.body, req.locale);
    const row = await appointmentService.createAppointment(user, body, req.locale, clinic);
    res.status(201).json(row);
  } catch (error) {
    next(error);
  }
}

async function updateAppointment(req, res, next) {
  try {
    const body = parseClinicBody(req.body, req.locale, true);
    res.json(await appointmentService.updateAppointment(req.authUser, appointmentId(req), body, req.locale));
  } catch (error) {
    next(error);
  }
}

async function deleteAppointment(req, res, next) {
  try {
    res.json(await appointmentService.deleteAppointment(req.authUser, appointmentId(req), req.locale));
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listAppointments,
  getAppointment,
  slots,
  createAppointment,
  updateAppointment,
  deleteAppointment,
};
