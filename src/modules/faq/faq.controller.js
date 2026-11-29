const { HttpError } = require("../../shared/http/errors");
const faqService = require("./faq.service");
const { parseFaqBody, parseListQuery } = require("./faq.validation");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function faqId(req) {
  if (!UUID.test(req.params.id || "")) {
    throw new HttpError(404, req.locale === "bn" ? "FAQ পাওয়া যায়নি।" : "FAQ not found.");
  }
  return req.params.id;
}

async function listFaqs(req, res, next) {
  try {
    const query = parseListQuery(req.query, req.locale);
    res.json(await faqService.listFaqs(query, req.locale));
  } catch (error) {
    next(error);
  }
}

async function getFaq(req, res, next) {
  try {
    res.json(await faqService.getFaq(faqId(req), req.locale));
  } catch (error) {
    next(error);
  }
}

async function createFaq(req, res, next) {
  try {
    const body = parseFaqBody(req.body, req.locale, false);
    res.status(201).json(await faqService.createFaq(req.authUser, body, req.locale));
  } catch (error) {
    next(error);
  }
}

async function updateFaq(req, res, next) {
  try {
    const body = parseFaqBody(req.body, req.locale, true);
    res.json(await faqService.updateFaq(req.authUser, faqId(req), body, req.locale));
  } catch (error) {
    next(error);
  }
}

async function deleteFaq(req, res, next) {
  try {
    res.json(await faqService.deleteFaq(req.authUser, faqId(req), req.locale));
  } catch (error) {
    next(error);
  }
}

module.exports = { listFaqs, getFaq, createFaq, updateFaq, deleteFaq };
