const { z } = require("zod");
const { HttpError } = require("../../shared/http/errors");
const { localizedStringSchema } = require("../../shared/localized");

function hasText(value) {
  return Boolean(value && ((value.en && value.en.trim()) || (value.bn && value.bn.trim())));
}

const requiredText = localizedStringSchema.refine(hasText);
const optionalText = localizedStringSchema.nullable().optional();

const includedItem = localizedStringSchema.refine(hasText);

const feeBodySchema = z
  .object({
    name: requiredText,
    type: z.enum(["OFFLINE", "ONLINE"]),
    priceText: z.string().trim().min(1).max(40),
    perLabel: requiredText,
    shortDescription: optionalText,
    duration: optionalText,
    highlighted: z.boolean().optional(),
    showOnWebsite: z.boolean().optional(),
    listHeading: optionalText,
    includedItems: z.array(includedItem).max(30).optional(),
    buttonText: requiredText.optional(),
  })
  .strict();

const feeUpdateSchema = z
  .object({
    name: requiredText.optional(),
    type: z.enum(["OFFLINE", "ONLINE"]).optional(),
    priceText: z.string().trim().min(1).max(40).optional(),
    perLabel: requiredText.optional(),
    shortDescription: optionalText,
    duration: optionalText,
    highlighted: z.boolean().optional(),
    showOnWebsite: z.boolean().optional(),
    listHeading: optionalText,
    includedItems: z.array(includedItem).max(30).optional(),
    buttonText: requiredText.optional(),
  })
  .strict();

const listQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  type: z.enum(["OFFLINE", "ONLINE"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

function fail(locale, field) {
  const message =
    locale === "bn"
      ? field
        ? `${field} সঠিক নয়।`
        : "ফির তথ্য সঠিক নয়।"
      : field
        ? `${field} is not valid.`
        : "Fee details are not valid.";
  throw new HttpError(400, message);
}

function fieldName(issue) {
  if (!issue) return "";
  if (issue.path && issue.path.length) return issue.path.join(".");
  if (issue.keys && issue.keys.length) return issue.keys.join(", ");
  return "";
}

function blankToNull(value) {
  if (value === undefined) return undefined;
  if (!value || !hasText(value)) return null;
  return value;
}

function normalize(data) {
  return {
    ...data,
    shortDescription: blankToNull(data.shortDescription),
    duration: blankToNull(data.duration),
    listHeading: blankToNull(data.listHeading),
  };
}

function parseFeeBody(body, locale, partial) {
  const parsed = (partial ? feeUpdateSchema : feeBodySchema).safeParse(body || {});
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  return normalize(parsed.data);
}

function parseListQuery(query, locale) {
  const parsed = listQuerySchema.safeParse(query || {});
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  return parsed.data;
}

module.exports = { parseFeeBody, parseListQuery };
