const { z } = require("zod");
const { HttpError } = require("../../shared/http/errors");
const { localizedStringSchema } = require("../../shared/localized");

function hasText(value) {
  return Boolean((value.en && value.en.trim()) || (value.bn && value.bn.trim()));
}

const localizedField = localizedStringSchema.refine(hasText);

const faqBodySchema = z
  .object({
    question: localizedField,
    answer: localizedField,
    sortOrder: z.number().int().min(0).optional(),
  })
  .strict();

const faqUpdateSchema = z
  .object({
    question: localizedField.optional(),
    answer: localizedField.optional(),
    sortOrder: z.number().int().min(0).optional(),
  })
  .strict();

const listQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(6),
  home: z.enum(["true", "false", "1", "0"]).optional(),
});

function fail(locale, field) {
  const message =
    locale === "bn"
      ? field
        ? `${field} সঠিক নয়।`
        : "প্রশ্ন এবং উত্তর দিন।"
      : field
        ? `${field} is not valid.`
        : "Question and answer are required.";
  throw new HttpError(400, message);
}

function parseFaqBody(body, locale, partial) {
  const parsed = (partial ? faqUpdateSchema : faqBodySchema).safeParse(body || {});
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue && (issue.path.join(".") || (issue.keys && issue.keys.join(", ")));
    fail(locale, field);
  }
  return parsed.data;
}

function parseListQuery(query, locale) {
  const parsed = listQuerySchema.safeParse(query || {});
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    fail(locale, issue && issue.path.join("."));
  }
  return {
    ...parsed.data,
    home: parsed.data.home === "true" || parsed.data.home === "1",
  };
}

module.exports = { parseFaqBody, parseListQuery };
