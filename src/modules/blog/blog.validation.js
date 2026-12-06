const { z } = require("zod");
const { HttpError } = require("../../shared/http/errors");
const { localizedStringSchema } = require("../../shared/localized");

function hasText(value) {
  return Boolean(value && ((value.en && value.en.trim()) || (value.bn && value.bn.trim())));
}

const textField = localizedStringSchema.refine(hasText);
const optionalText = localizedStringSchema.nullable().optional();
const itemsField = z.array(textField).max(30);
const sideField = z.string().trim().toUpperCase().pipe(z.enum(["LEFT", "RIGHT"]));

const MONTHS = {
  january: 1,
  february: 2,
  march: 3,
  april: 4,
  may: 5,
  june: 6,
  july: 7,
  august: 8,
  september: 9,
  october: 10,
  november: 11,
  december: 12,
};

function validIso(year, month, day) {
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (
    date.getUTCFullYear() !== Number(year) ||
    date.getUTCMonth() !== Number(month) - 1 ||
    date.getUTCDate() !== Number(day)
  ) {
    return null;
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseDate(value) {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (iso) return validIso(iso[1], iso[2], iso[3]);
  const named = /^([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})$/.exec(value);
  if (!named) return null;
  const month = MONTHS[named[1].toLowerCase()];
  if (!month) return null;
  return validIso(named[3], month, named[2]);
}

const dateField = z.string().trim().min(1).transform((value, ctx) => {
  const parsed = parseDate(value);
  if (!parsed) {
    ctx.addIssue({ code: z.ZodIssueCode.custom });
    return z.NEVER;
  }
  return parsed;
});

const textSectionSchema = z
  .object({
    heading: textField,
    body: textField,
  })
  .strict();

const imageSectionSchema = z
  .object({
    after: z.coerce.number().int().min(1).max(40).optional(),
    heading: textField,
    body: optionalText,
    items: itemsField.optional(),
    closingText: optionalText,
    imageSide: sideField.optional(),
  })
  .strict();

const listSectionSchema = z
  .object({
    after: z.coerce.number().int().min(1).max(40).optional(),
    heading: textField,
    body: optionalText,
    items: itemsField.optional(),
    closingText: optionalText,
  })
  .strict();

const blogBodySchema = z
  .object({
    title: textField,
    publishedOn: dateField,
    imageAlt: optionalText,
    introduction: textField,
    textSections: z.array(textSectionSchema).max(30).optional(),
    imageSections: z.array(imageSectionSchema).max(30).optional(),
    listSections: z.array(listSectionSchema).max(30).optional(),
  })
  .strict();

const blogUpdateSchema = z
  .object({
    title: textField.optional(),
    publishedOn: dateField.optional(),
    imageAlt: optionalText,
    imageUrl: z.string().trim().max(500).nullable().optional(),
    introduction: textField.optional(),
    textSections: z.array(textSectionSchema).max(30).optional(),
    imageSections: z.array(imageSectionSchema).max(30).optional(),
    listSections: z.array(listSectionSchema).max(30).optional(),
  })
  .strict();

const listQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

const JSON_KEYS = ["title", "imageAlt", "introduction", "textSections", "imageSections", "listSections"];

function fail(locale, field) {
  const message =
    locale === "bn"
      ? field
        ? `${field} সঠিক নয়।`
        : "ব্লগের তথ্য সঠিক নয়।"
      : field
        ? `${field} is not valid.`
        : "Blog details are not valid.";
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

function cleanImageSection(section) {
  return {
    after: section.after || 1,
    heading: section.heading,
    body: blankToNull(section.body),
    items: section.items || [],
    closingText: blankToNull(section.closingText),
    imageSide: section.imageSide || "RIGHT",
  };
}

function cleanListSection(section) {
  return {
    after: section.after || 1,
    heading: section.heading,
    body: blankToNull(section.body),
    items: section.items || [],
    closingText: blankToNull(section.closingText),
  };
}

function parseBlogBody(body, locale, partial) {
  const parsed = (partial ? blogUpdateSchema : blogBodySchema).safeParse(unwrap(body));
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  const data = parsed.data;
  data.imageAlt = blankToNull(data.imageAlt);
  if (data.imageSections) data.imageSections = data.imageSections.map(cleanImageSection);
  if (data.listSections) data.listSections = data.listSections.map(cleanListSection);
  if (!partial) {
    data.textSections = data.textSections || [];
    data.imageSections = data.imageSections || [];
    data.listSections = data.listSections || [];
  }
  return data;
}

function parseListQuery(query, locale) {
  const parsed = listQuerySchema.safeParse(query || {});
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  return parsed.data;
}

module.exports = { parseBlogBody, parseListQuery };
