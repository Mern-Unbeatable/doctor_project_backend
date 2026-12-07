const { z } = require("zod");
const { HttpError } = require("../../shared/http/errors");
const { localizedStringSchema } = require("../../shared/localized");

function hasText(value) {
  return Boolean(value && ((value.en && value.en.trim()) || (value.bn && value.bn.trim())));
}

const textField = localizedStringSchema.refine(hasText);
const optionalText = localizedStringSchema.nullable().optional();
const sectionSchema = z
  .object({
    heading: textField,
    body: textField,
  })
  .strict();

const caseStudyBodySchema = z
  .object({
    title: textField,
    imageAlt: optionalText,
    sections: z.array(sectionSchema).max(30).optional(),
    treatmentHeading: textField,
    treatmentLead: optionalText,
    treatmentItems: z.array(textField).max(40).optional(),
    treatmentImageAlt: optionalText,
    closingSections: z.array(sectionSchema).max(30).optional(),
  })
  .strict();

const caseStudyUpdateSchema = z
  .object({
    title: textField.optional(),
    imageAlt: optionalText,
    imageUrl: z.string().trim().max(500).nullable().optional(),
    sections: z.array(sectionSchema).max(30).optional(),
    treatmentHeading: textField.optional(),
    treatmentLead: optionalText,
    treatmentItems: z.array(textField).max(40).optional(),
    treatmentImageAlt: optionalText,
    treatmentImageUrl: z.string().trim().max(500).nullable().optional(),
    closingSections: z.array(sectionSchema).max(30).optional(),
  })
  .strict();

const listQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

const JSON_KEYS = [
  "title",
  "imageAlt",
  "sections",
  "treatmentHeading",
  "treatmentLead",
  "treatmentItems",
  "treatmentImageAlt",
  "closingSections",
];

function fail(locale, field) {
  const message =
    locale === "bn"
      ? field
        ? `${field} সঠিক নয়।`
        : "কেস স্টাডির তথ্য সঠিক নয়।"
      : field
        ? `${field} is not valid.`
        : "Case study details are not valid.";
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
  if (source.treatmentImageUrl === "") source.treatmentImageUrl = null;
  return source;
}

function blankToNull(value) {
  if (value === undefined) return undefined;
  if (!value || !hasText(value)) return null;
  return value;
}

function parseCaseStudyBody(body, locale, partial) {
  const parsed = (partial ? caseStudyUpdateSchema : caseStudyBodySchema).safeParse(unwrap(body));
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  const data = parsed.data;
  data.imageAlt = blankToNull(data.imageAlt);
  data.treatmentImageAlt = blankToNull(data.treatmentImageAlt);
  data.treatmentLead = blankToNull(data.treatmentLead);
  if (!partial) {
    data.sections = data.sections || [];
    data.closingSections = data.closingSections || [];
    data.treatmentItems = data.treatmentItems || [];
  }
  return data;
}

function parseListQuery(query, locale) {
  const parsed = listQuerySchema.safeParse(query || {});
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  return parsed.data;
}

module.exports = { parseCaseStudyBody, parseListQuery };
