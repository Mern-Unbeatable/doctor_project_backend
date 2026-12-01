const { z } = require("zod");
const { HttpError } = require("../../shared/http/errors");
const { localizedStringSchema } = require("../../shared/localized");

const DAYS = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];

function hasText(value) {
  return Boolean((value.en && value.en.trim()) || (value.bn && value.bn.trim()));
}

function parseClock(value) {
  const match = String(value || "")
    .trim()
    .toUpperCase()
    .match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/);
  if (!match) return null;

  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const suffix = match[3];
  if (minute > 59) return null;

  if (suffix) {
    if (hour < 1 || hour > 12) return null;
    if (suffix === "AM") hour = hour === 12 ? 0 : hour;
    else hour = hour === 12 ? 12 : hour + 12;
  } else if (hour > 23) {
    return null;
  }

  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

const clockSchema = z.string().trim().min(1).max(11).transform((value, ctx) => {
  const parsed = parseClock(value);
  if (!parsed) {
    ctx.addIssue({ code: "custom" });
    return z.NEVER;
  }
  return parsed;
});

const daysSchema = z
  .array(z.enum(DAYS))
  .max(7)
  .transform((days) => DAYS.filter((day) => days.includes(day)));

const optionalAltSchema = z
  .object({
    en: z.string(),
    bn: z.string(),
  })
  .nullable()
  .optional();

const chamberBodySchema = z
  .object({
    name: localizedStringSchema.refine(hasText),
    address: localizedStringSchema.refine(hasText),
    offlineFeeText: z.string().trim().min(1).max(40),
    openDays: daysSchema,
    opensAt: clockSchema,
    closesAt: clockSchema,
    imageAlt: optionalAltSchema,
    imageUrl: z.string().trim().max(500).nullable().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.closesAt <= value.opensAt) {
      ctx.addIssue({ code: "custom", path: ["closesAt"] });
    }
  });

const chamberUpdateSchema = z
  .object({
    name: localizedStringSchema.refine(hasText).optional(),
    address: localizedStringSchema.refine(hasText).optional(),
    offlineFeeText: z.string().trim().min(1).max(40).optional(),
    openDays: daysSchema.optional(),
    opensAt: clockSchema.optional(),
    closesAt: clockSchema.optional(),
    imageAlt: optionalAltSchema,
    imageUrl: z.string().trim().max(500).nullable().optional(),
  })
  .strict();

const listQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

const moveSchema = z
  .object({
    direction: z.enum(["up", "down"]),
  })
  .strict();

function fail(locale, field) {
  const message =
    locale === "bn"
      ? field
        ? `${field} সঠিক নয়।`
        : "চেম্বারের তথ্য সঠিক নয়।"
      : field
        ? `${field} is not valid.`
        : "Chamber details are not valid.";
  throw new HttpError(400, message);
}

function unwrap(body) {
  const source = body && typeof body === "object" ? { ...body } : {};
  for (const key of ["name", "address", "imageAlt", "openDays"]) {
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

function fieldName(issue) {
  if (!issue) return "";
  if (issue.path && issue.path.length) return issue.path.join(".");
  if (issue.keys && issue.keys.length) return issue.keys.join(", ");
  return "";
}

function parseChamberBody(body, locale, partial) {
  const parsed = (partial ? chamberUpdateSchema : chamberBodySchema).safeParse(unwrap(body));
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  return parsed.data;
}

function parseListQuery(query, locale) {
  const parsed = listQuerySchema.safeParse(query || {});
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  return parsed.data;
}

function parseMove(body, locale) {
  const parsed = moveSchema.safeParse(body || {});
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  return parsed.data;
}

module.exports = { parseChamberBody, parseListQuery, parseMove, parseClock };
