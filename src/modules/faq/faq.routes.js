const { Router } = require("express");
const { requireAuth } = require("../auth/auth.controller");
const { createFaq, deleteFaq, getFaq, listFaqs, updateFaq } = require("./faq.controller");

const faqRouter = Router();

faqRouter.get("/", listFaqs);
faqRouter.get("/:id", getFaq);
faqRouter.post("/", requireAuth, createFaq);
faqRouter.patch("/:id", requireAuth, updateFaq);
faqRouter.delete("/:id", requireAuth, deleteFaq);

module.exports = { faqRouter };
