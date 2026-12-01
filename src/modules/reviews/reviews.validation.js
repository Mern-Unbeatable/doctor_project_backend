const { z } = require("zod");
const { HttpError } = require("../../shared/http/errors");
const { localizedStringSchema } = require("../../shared/localized");

function hasText(value) {
  return Boolean((value.en && value.en.trim()) || (value.bn && value.bn.trim()));
}

const labelSchema = localizedStringSchema.nullable().optional();

const reviewBodySchema = z
  .object({
    body: localizedStringSchema.refine(hasText),
    patientName: z.string().trim().min(1).max(80),
    label: labelSchema,
    rating: z.coerce.number().int().min(1).max(5),
  })
  .strict();

const reviewUpdateSchema = z
  .object({
    body: localizedStringSchema.refine(hasText).optional(),
    patientName: z.string().trim().min(1).max(80).optional(),
    label: labelSchema,
    rating: z.coerce.number().int().min(1).max(5).optional(),
  })
  .strict();

const listQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(6),
});

function fail(locale, field) {
  const message =
    locale === "bn"
      ? field
        ? `${field} সঠিক নয়।`
        : "রিভিউর তথ্য সঠিক নয়।"
      : field
        ? `${field} is not valid.`
        : "Review details are not valid.";
  throw new HttpError(400, message);
}

function fieldName(issue) {
  if (!issue) return "";
  if (issue.path && issue.path.length) return issue.path.join(".");
  if (issue.keys && issue.keys.length) return issue.keys.join(", ");
  return "";
}

function parseReviewBody(body, locale, partial) {
  const parsed = (partial ? reviewUpdateSchema : reviewBodySchema).safeParse(body || {});
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  const data = parsed.data;
  if (data.label && !hasText(data.label)) data.label = null;
  return data;
}

function parseListQuery(query, locale) {
  const parsed = listQuerySchema.safeParse(query || {});
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  return parsed.data;
}

module.exports = { parseReviewBody, parseListQuery };
