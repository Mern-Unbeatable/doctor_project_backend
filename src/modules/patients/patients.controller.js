const { HttpError } = require("../../shared/http/errors");
const patientService = require("./patients.service");
const { parseListQuery, parsePatientBody } = require("./patients.validation");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function patientId(req) {
  if (!UUID.test(req.params.id || "")) {
    throw new HttpError(404, req.locale === "bn" ? "রোগী পাওয়া যায়নি।" : "Patient not found.");
  }
  return req.params.id;
}

async function listPatients(req, res, next) {
  try {
    const query = parseListQuery(req.query, req.locale);
    res.json(await patientService.listPatients(req.authUser, query, req.locale));
  } catch (error) {
    next(error);
  }
}

async function exportPatients(req, res, next) {
  try {
    const query = parseListQuery(req.query, req.locale);
    const pdf = await patientService.exportPatients(req.authUser, query, req.locale);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", 'attachment; filename="patients.pdf"');
    res.send(pdf);
  } catch (error) {
    next(error);
  }
}

async function getPatient(req, res, next) {
  try {
    res.json(await patientService.getPatient(req.authUser, patientId(req), req.locale));
  } catch (error) {
    next(error);
  }
}

async function createPatient(req, res, next) {
  try {
    const body = parsePatientBody(req.body, req.locale, false);
    const row = await patientService.createPatient(req.authUser, body, req.locale);
    res.status(201).json(row);
  } catch (error) {
    next(error);
  }
}

async function updatePatient(req, res, next) {
  try {
    const body = parsePatientBody(req.body, req.locale, true);
    res.json(await patientService.updatePatient(req.authUser, patientId(req), body, req.locale));
  } catch (error) {
    next(error);
  }
}

async function deletePatient(req, res, next) {
  try {
    res.json(await patientService.deletePatient(req.authUser, patientId(req), req.locale));
  } catch (error) {
    next(error);
  }
}

module.exports = { listPatients, exportPatients, getPatient, createPatient, updatePatient, deletePatient };
