const { z } = require("zod");
const { HttpError } = require("../../shared/http/errors");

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
  const slash = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  if (slash) return validIso(slash[3], slash[1], slash[2]);
  const named = /^([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})$/.exec(value);
  if (!named) return null;
  const month = MONTHS[named[1].toLowerCase()];
  if (!month) return null;
  return validIso(named[3], month, named[2]);
}

const dateField = z
  .string()
  .trim()
  .nullable()
  .optional()
  .transform((value, ctx) => {
    if (value === undefined) return undefined;
    if (value === null || value === "") return null;
    const parsed = parseDate(value);
    if (!parsed) {
      ctx.addIssue({ code: z.ZodIssueCode.custom });
      return z.NEVER;
    }
    return parsed;
  });

const optionalText = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((value) => {
      if (value === undefined) return undefined;
      if (value === null) return null;
      return value || null;
    });

const patientBodySchema = z
  .object({
    fullName: z.string().trim().min(1).max(120),
    age: z.coerce.number().int().min(0).max(150),
    gender: z.enum(["MALE", "FEMALE", "OTHER"]).nullable().optional(),
    phone: optionalText(30),
    email: z.union([z.string().trim().email().max(200), z.literal(""), z.null()]).optional(),
    mainCondition: optionalText(200),
    consultationType: z.enum(["OFFLINE", "ONLINE"]).optional(),
    visitCount: z.coerce.number().int().min(0).max(100000).optional(),
    lastVisit: dateField,
    notes: optionalText(5000),
  })
  .strict();

const patientUpdateSchema = z
  .object({
    fullName: z.string().trim().min(1).max(120).optional(),
    age: z.coerce.number().int().min(0).max(150).nullable().optional(),
    gender: z.enum(["MALE", "FEMALE", "OTHER"]).nullable().optional(),
    phone: optionalText(30),
    email: z.union([z.string().trim().email().max(200), z.literal(""), z.null()]).optional(),
    mainCondition: optionalText(200),
    consultationType: z.enum(["OFFLINE", "ONLINE"]).optional(),
    visitCount: z.coerce.number().int().min(0).max(100000).optional(),
    lastVisit: dateField,
    notes: optionalText(5000),
  })
  .strict();

const listQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  consultationType: z
    .string()
    .trim()
    .optional()
    .transform((value, ctx) => {
      if (value === undefined || value === "") return undefined;
      const normalized = value.toUpperCase();
      if (normalized !== "OFFLINE" && normalized !== "ONLINE") {
        ctx.addIssue({ code: z.ZodIssueCode.custom });
        return z.NEVER;
      }
      return normalized;
    }),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

function fail(locale, field) {
  const message =
    locale === "bn"
      ? field
        ? `${field} সঠিক নয়।`
        : "রোগীর তথ্য সঠিক নয়।"
      : field
        ? `${field} is not valid.`
        : "Patient details are not valid.";
  throw new HttpError(400, message);
}

function fieldName(issue) {
  if (!issue) return "";
  if (issue.path && issue.path.length) return issue.path.join(".");
  if (issue.keys && issue.keys.length) return issue.keys.join(", ");
  return "";
}

function parsePatientBody(body, locale, partial) {
  const parsed = (partial ? patientUpdateSchema : patientBodySchema).safeParse(body || {});
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  const data = parsed.data;
  if (data.email !== undefined) data.email = data.email || null;
  return data;
}

function parseListQuery(query, locale) {
  const parsed = listQuerySchema.safeParse(query || {});
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  return parsed.data;
}

module.exports = { parsePatientBody, parseListQuery };
