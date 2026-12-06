const { z } = require("zod");
const { HttpError } = require("../../shared/http/errors");
const { localizedStringSchema } = require("../../shared/localized");

function hasText(value) {
  return Boolean(value && ((value.en && value.en.trim()) || (value.bn && value.bn.trim())));
}

const textField = localizedStringSchema.refine(hasText);
const optionalText = localizedStringSchema.nullable().optional();

const textSectionSchema = z
  .object({
    kind: z.literal("TEXT"),
    heading: textField,
    body: textField,
  })
  .strict();

const imageSectionSchema = z
  .object({
    kind: z.literal("IMAGE_LIST"),
    heading: textField,
    body: optionalText,
    items: z.array(textField).max(30).optional(),
  })
  .strict();

const sectionSchema = z.discriminatedUnion("kind", [textSectionSchema, imageSectionSchema]);

const expertiseBodySchema = z
  .object({
    title: textField,
    imageAlt: optionalText,
    introduction: textField,
    closingHeading: optionalText,
    closingText: optionalText,
    sections: z.array(sectionSchema).max(30).optional(),
  })
  .strict();

const expertiseUpdateSchema = z
  .object({
    title: textField.optional(),
    imageAlt: optionalText,
    imageUrl: z.string().trim().max(500).nullable().optional(),
    introduction: textField.optional(),
    closingHeading: optionalText,
    closingText: optionalText,
    sections: z.array(sectionSchema).max(30).optional(),
  })
  .strict();

const listQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

const JSON_KEYS = ["title", "imageAlt", "introduction", "closingHeading", "closingText", "sections"];

function fail(locale, field) {
  const message =
    locale === "bn"
      ? field
        ? `${field} সঠিক নয়।`
        : "দক্ষতার তথ্য সঠিক নয়।"
      : field
        ? `${field} is not valid.`
        : "Expertise details are not valid.";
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
  if (source.imageUrl === "") source.imageUrl = null;
  return source;
}

function blankToNull(value) {
  if (value === undefined) return undefined;
  if (!value || !hasText(value)) return null;
  return value;
}

function cleanSection(section) {
  if (section.kind === "TEXT") return section;
  return {
    kind: "IMAGE_LIST",
    heading: section.heading,
    body: blankToNull(section.body),
    items: section.items || [],
  };
}

function parseExpertiseBody(body, locale, partial) {
  const parsed = (partial ? expertiseUpdateSchema : expertiseBodySchema).safeParse(unwrap(body));
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  const data = parsed.data;
  data.imageAlt = blankToNull(data.imageAlt);
  data.closingHeading = blankToNull(data.closingHeading);
  data.closingText = blankToNull(data.closingText);
  if (data.sections) data.sections = data.sections.map(cleanSection);
  else if (!partial) data.sections = [];
  return data;
}

function parseListQuery(query, locale) {
  const parsed = listQuerySchema.safeParse(query || {});
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  return parsed.data;
}

module.exports = { parseExpertiseBody, parseListQuery };
