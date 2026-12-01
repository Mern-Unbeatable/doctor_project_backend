const { Router } = require("express");
const { requireAuth } = require("../auth/auth.controller");
const { createReview, deleteReview, getReview, listReviews, updateReview } = require("./reviews.controller");

const reviewsRouter = Router();

reviewsRouter.get("/", listReviews);
reviewsRouter.get("/:id", getReview);
reviewsRouter.post("/", requireAuth, createReview);
reviewsRouter.patch("/:id", requireAuth, updateReview);
reviewsRouter.delete("/:id", requireAuth, deleteReview);

module.exports = { reviewsRouter };
