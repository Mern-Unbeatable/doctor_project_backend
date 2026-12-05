const { HttpError } = require("../../shared/http/errors");
const { publicBase } = require("../../shared/uploads");
const serviceService = require("./services.service");
const { parseListQuery, parseServiceBody } = require("./services.validation");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function serviceId(req) {
  if (!UUID.test(req.params.id || "")) {
    throw new HttpError(404, req.locale === "bn" ? "সেবা পাওয়া যায়নি।" : "Service not found.");
  }
  return req.params.id;
}

function filesFrom(req) {
  const files = req.files || {};
  return {
    image: files.image && files.image[0],
    audienceImage: files.audienceImage && files.audienceImage[0],
    whyImage: files.whyImage && files.whyImage[0],
  };
}

async function listServices(req, res, next) {
  try {
    res.json(await serviceService.listServices(parseListQuery(req.query, req.locale)));
  } catch (error) {
    next(error);
  }
}

async function getService(req, res, next) {
  try {
    res.json(await serviceService.getService(req.params.id, req.locale));
  } catch (error) {
    next(error);
  }
}

async function createService(req, res, next) {
  try {
    const body = parseServiceBody(req.body, req.locale, false);
    const service = await serviceService.createService(req.authUser, body, filesFrom(req), publicBase(req), req.locale);
    res.status(201).json(service);
  } catch (error) {
    next(error);
  }
}

async function updateService(req, res, next) {
  try {
    const body = parseServiceBody(req.body, req.locale, true);
    const service = await serviceService.updateService(
      req.authUser,
      serviceId(req),
      body,
      filesFrom(req),
      publicBase(req),
      req.locale,
    );
    res.json(service);
  } catch (error) {
    next(error);
  }
}

async function deleteService(req, res, next) {
  try {
    res.json(await serviceService.deleteService(req.authUser, serviceId(req), req.locale));
  } catch (error) {
    next(error);
  }
}

module.exports = { listServices, getService, createService, updateService, deleteService };
