const { z } = require("zod");
const { HttpError } = require("../../shared/http/errors");
const { localizedStringSchema } = require("../../shared/localized");

function hasText(value) {
  return Boolean(value && ((value.en && value.en.trim()) || (value.bn && value.bn.trim())));
}

const textField = localizedStringSchema.refine(hasText);
const optionalText = localizedStringSchema.nullable().optional();
const listField = z.array(textField).max(40);
const imageUrl = z.string().trim().max(500).nullable().optional();

const whyCardSchema = z
  .object({
    icon: z.string().trim().min(1).max(40),
    title: textField,
    text: textField,
  })
  .strict();

const aboutBodySchema = z
  .object({
    pageTitle: textField,
    introduction: textField,
    imageAlt: optionalText,
    educationHeading: textField,
    educationIntro: textField,
    qualifications: listField.optional(),
    educationImageAlt: optionalText,
    expertiseHeading: textField,
    expertiseIntro: textField,
    expertiseItems: listField.optional(),
    expertiseImageAlt: optionalText,
    whyHeading: textField,
    whyCards: z.array(whyCardSchema).max(20).optional(),
    treatmentHeading: textField,
    treatmentBody: textField,
    placesHeading: textField,
    placesIntro: optionalText,
    onlineCardTitle: textField,
    onlineCardLine: optionalText,
    onlineImageAlt: optionalText,
  })
  .strict();

const aboutUpdateSchema = z
  .object({
    pageTitle: textField.optional(),
    introduction: textField.optional(),
    imageAlt: optionalText,
    imageUrl,
    educationHeading: textField.optional(),
    educationIntro: textField.optional(),
    qualifications: listField.optional(),
    educationImageAlt: optionalText,
    educationImageUrl: imageUrl,
    expertiseHeading: textField.optional(),
    expertiseIntro: textField.optional(),
    expertiseItems: listField.optional(),
    expertiseImageAlt: optionalText,
    expertiseImageUrl: imageUrl,
    whyHeading: textField.optional(),
    whyCards: z.array(whyCardSchema).max(20).optional(),
    treatmentHeading: textField.optional(),
    treatmentBody: textField.optional(),
    placesHeading: textField.optional(),
    placesIntro: optionalText,
    onlineCardTitle: textField.optional(),
    onlineCardLine: optionalText,
    onlineImageAlt: optionalText,
    onlineImageUrl: imageUrl,
  })
  .strict();

const JSON_KEYS = [
  "pageTitle",
  "introduction",
  "imageAlt",
  "educationHeading",
  "educationIntro",
  "qualifications",
  "educationImageAlt",
  "expertiseHeading",
  "expertiseIntro",
  "expertiseItems",
  "expertiseImageAlt",
  "whyHeading",
  "whyCards",
  "treatmentHeading",
  "treatmentBody",
  "placesHeading",
  "placesIntro",
  "onlineCardTitle",
  "onlineCardLine",
  "onlineImageAlt",
];

const URL_KEYS = ["imageUrl", "educationImageUrl", "expertiseImageUrl", "onlineImageUrl"];

function fail(locale, field) {
  const message =
    locale === "bn"
      ? field
        ? `${field} সঠিক নয়।`
        : "পরিচিতির তথ্য সঠিক নয়।"
      : field
        ? `${field} is not valid.`
        : "About page details are not valid.";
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
  for (const key of URL_KEYS) {
    if (source[key] === "") source[key] = null;
  }
  return source;
}

function blankToNull(value) {
  if (value === undefined) return undefined;
  if (!value || !hasText(value)) return null;
  return value;
}

function parseAboutBody(body, locale, partial) {
  const parsed = (partial ? aboutUpdateSchema : aboutBodySchema).safeParse(unwrap(body));
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  const data = parsed.data;
  for (const key of ["imageAlt", "educationImageAlt", "expertiseImageAlt", "onlineImageAlt", "placesIntro", "onlineCardLine"]) {
    if (key in data) data[key] = blankToNull(data[key]);
  }
  if (!partial) {
    data.qualifications = data.qualifications || [];
    data.expertiseItems = data.expertiseItems || [];
    data.whyCards = data.whyCards || [];
  }
  return data;
}

module.exports = { parseAboutBody };
