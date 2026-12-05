const { z } = require("zod");
const { HttpError } = require("../../shared/http/errors");
const { localizedStringSchema } = require("../../shared/localized");

function hasText(value) {
  return Boolean(value && ((value.en && value.en.trim()) || (value.bn && value.bn.trim())));
}

const textField = localizedStringSchema.refine(hasText);
const optionalText = localizedStringSchema.nullable().optional();
const itemList = z.array(textField).max(30);

const serviceBodySchema = z
  .object({
    name: textField,
    imageAlt: optionalText,
    introduction: textField,
    includedItems: itemList.min(1),
    audienceItems: itemList.optional(),
    audienceImageAlt: optionalText,
    consultationApproach: textField,
    whyHeading: textField,
    whyItems: itemList.optional(),
    whyImageAlt: optionalText,
  })
  .strict();

const serviceUpdateSchema = z
  .object({
    name: textField.optional(),
    imageAlt: optionalText,
    imageUrl: z.string().trim().max(500).nullable().optional(),
    introduction: textField.optional(),
    includedItems: itemList.min(1).optional(),
    audienceItems: itemList.optional(),
    audienceImageAlt: optionalText,
    audienceImageUrl: z.string().trim().max(500).nullable().optional(),
    consultationApproach: textField.optional(),
    whyHeading: textField.optional(),
    whyItems: itemList.optional(),
    whyImageAlt: optionalText,
    whyImageUrl: z.string().trim().max(500).nullable().optional(),
  })
  .strict();

const listQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

const JSON_KEYS = [
  "name",
  "imageAlt",
  "introduction",
  "includedItems",
  "audienceItems",
  "audienceImageAlt",
  "consultationApproach",
  "whyHeading",
  "whyItems",
  "whyImageAlt",
];

function fail(locale, field) {
  const message =
    locale === "bn"
      ? field
        ? `${field} সঠিক নয়।`
        : "সেবার তথ্য সঠিক নয়।"
      : field
        ? `${field} is not valid.`
        : "Service details are not valid.";
  throw new HttpError(400, message);
}

function fieldName(issue) {
  if (!issue) return "";
  if (issue.path && issue.path.length) return issue.path.join(".");
  if (issue.keys && issue.keys.length) return issue.keys.join(", ");
  return "";
}

function unwrap(body) {
  const source = body && typeof body === "object" ? { ...body } : {};
  for (const key of JSON_KEYS) {
    if (typeof source[key] === "string" && source[key].trim()) {
      try {
        source[key] = JSON.parse(source[key]);
      } catch {
        // Leave the raw value so validation can reject it.
      }
    }
  }
  for (const key of ["imageUrl", "audienceImageUrl", "whyImageUrl"]) {
    if (source[key] === "") source[key] = null;
  }
  return source;
}

function blankToNull(value) {
  if (value === undefined) return undefined;
  if (!value || !hasText(value)) return null;
  return value;
}

function parseServiceBody(body, locale, partial) {
  const parsed = (partial ? serviceUpdateSchema : serviceBodySchema).safeParse(unwrap(body));
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  const data = parsed.data;
  data.imageAlt = blankToNull(data.imageAlt);
  data.audienceImageAlt = blankToNull(data.audienceImageAlt);
  data.whyImageAlt = blankToNull(data.whyImageAlt);
  if (!partial) {
    data.audienceItems = data.audienceItems || [];
    data.whyItems = data.whyItems || [];
  }
  return data;
}

function parseListQuery(query, locale) {
  const parsed = listQuerySchema.safeParse(query || {});
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  return parsed.data;
}

module.exports = { parseServiceBody, parseListQuery };
