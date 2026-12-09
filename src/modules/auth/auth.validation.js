const { z } = require("zod");
const { HttpError } = require("../../shared/http/errors");
const { localizedStringSchema } = require("../../shared/localized");

const BLOOD_GROUPS = [
  "A_POSITIVE",
  "A_NEGATIVE",
  "B_POSITIVE",
  "B_NEGATIVE",
  "AB_POSITIVE",
  "AB_NEGATIVE",
  "O_POSITIVE",
  "O_NEGATIVE",
];

const loginSchema = z.object({
  phone: z.string().trim().min(6),
  otp: z.string().trim().min(4),
});

const optionalEmail = z.union([z.string().trim().email().max(200), z.literal(""), z.null()]).optional();
const optionalText = (max) => z.union([z.string().trim().max(max), z.literal(""), z.null()]).optional();

const doctorProfileSchema = z
  .object({
    fullName: z.string().trim().min(1).max(120).optional(),
    specialty: z.string().trim().min(1).max(120).optional(),
    photoUrl: optionalText(2000),
    photoAlt: z.union([localizedStringSchema, z.null()]).optional(),
    availableForCall: z.boolean().optional(),
    email: optionalEmail,
    locale: z.enum(["EN", "BN"]).optional(),
  })
  .strict();

const compounderProfileSchema = z
  .object({
    fullName: z.string().trim().min(1).max(120).optional(),
    email: optionalEmail,
    locale: z.enum(["EN", "BN"]).optional(),
  })
  .strict();

const patientProfileSchema = z
  .object({
    fullName: z.string().trim().min(1).max(120).optional(),
    dateOfBirth: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.null()]).optional(),
    gender: z.union([z.enum(["MALE", "FEMALE", "OTHER"]), z.null()]).optional(),
    bloodGroup: z.union([z.enum(BLOOD_GROUPS), z.null()]).optional(),
    email: optionalEmail,
    address: optionalText(500),
    photoUrl: optionalText(2000),
    emergencyContactName: optionalText(120),
    emergencyContactPhone: optionalText(30),
    locale: z.enum(["EN", "BN"]).optional(),
  })
  .strict();

function fail(locale, messageEn, messageBn) {
  throw new HttpError(400, locale === "bn" ? messageBn : messageEn);
}

const phoneSchema = z.object({
  phone: z.string().trim().min(6),
});

function parseLogin(body, locale) {
  const parsed = loginSchema.safeParse(body || {});
  if (!parsed.success) {
    fail(locale, "Phone number and code are required.", "ফোন নম্বর এবং কোড দিন।");
  }
  return parsed.data;
}

function parsePhone(body, locale) {
  const parsed = phoneSchema.safeParse(body || {});
  if (!parsed.success) {
    fail(locale, "phone is not valid.", "phone সঠিক নয়।");
  }
  return parsed.data;
}

function parseProfile(role, body, locale) {
  const schema =
    role === "DOCTOR" ? doctorProfileSchema : role === "COMPOUNDER" ? compounderProfileSchema : patientProfileSchema;
  const parsed = schema.safeParse(body || {});
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue && (issue.path.join(".") || (issue.keys && issue.keys.join(", ")));
    fail(
      locale,
      field ? `${field} is not valid.` : "Profile details are not valid.",
      field ? `${field} সঠিক নয়।` : "প্রোফাইলের তথ্য সঠিক নয়।",
    );
  }
  return parsed.data;
}

module.exports = { parseLogin, parsePhone, parseProfile };
