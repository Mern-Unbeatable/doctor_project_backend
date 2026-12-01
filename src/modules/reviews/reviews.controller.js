const { HttpError } = require("../../shared/http/errors");
const reviewService = require("./reviews.service");
const { parseListQuery, parseReviewBody } = require("./reviews.validation");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function reviewId(req) {
  if (!UUID.test(req.params.id || "")) {
    throw new HttpError(404, req.locale === "bn" ? "রিভিউ পাওয়া যায়নি।" : "Review not found.");
  }
  return req.params.id;
}

async function listReviews(req, res, next) {
  try {
    const query = parseListQuery(req.query, req.locale);
    res.json(await reviewService.listReviews(query));
  } catch (error) {
    next(error);
  }
}

async function getReview(req, res, next) {
  try {
    res.json(await reviewService.getReview(reviewId(req), req.locale));
  } catch (error) {
    next(error);
  }
}

async function createReview(req, res, next) {
  try {
    const body = parseReviewBody(req.body, req.locale, false);
    res.status(201).json(await reviewService.createReview(req.authUser, body, req.locale));
  } catch (error) {
    next(error);
  }
}

async function updateReview(req, res, next) {
  try {
    const body = parseReviewBody(req.body, req.locale, true);
    res.json(await reviewService.updateReview(req.authUser, reviewId(req), body, req.locale));
  } catch (error) {
    next(error);
  }
}

async function deleteReview(req, res, next) {
  try {
    res.json(await reviewService.deleteReview(req.authUser, reviewId(req), req.locale));
  } catch (error) {
    next(error);
  }
}

module.exports = { listReviews, getReview, createReview, updateReview, deleteReview };
