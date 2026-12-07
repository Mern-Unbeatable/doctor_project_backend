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

function parseClock(value) {
  const ampm = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(String(value || "").trim());
  if (ampm) {
    let hour = Number(ampm[1]);
    const minute = Number(ampm[2]);
    const suffix = ampm[3].toUpperCase();
    if (hour < 1 || hour > 12 || minute > 59) return null;
    if (suffix === "AM" && hour === 12) hour = 0;
    if (suffix === "PM" && hour !== 12) hour += 12;
    return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  }
  const plain = /^(\d{2}):(\d{2})$/.exec(String(value || "").trim());
  if (!plain) return null;
  const hour = Number(plain[1]);
  const minute = Number(plain[2]);
  if (hour > 23 || minute > 59) return null;
  return `${plain[1]}:${plain[2]}`;
}

const dateField = z.string().trim().min(1).transform((value, ctx) => {
  const parsed = parseDate(value);
  if (!parsed) {
    ctx.addIssue({ code: z.ZodIssueCode.custom });
    return z.NEVER;
  }
  return parsed;
});

const timeField = z.string().trim().min(1).transform((value, ctx) => {
  const parsed = parseClock(value);
  if (!parsed) {
    ctx.addIssue({ code: z.ZodIssueCode.custom });
    return z.NEVER;
  }
  return parsed;
});

const optionalTime = z
  .string()
  .trim()
  .nullable()
  .optional()
  .transform((value, ctx) => {
    if (value === undefined) return undefined;
    if (value === null || value === "") return null;
    const parsed = parseClock(value);
    if (!parsed) {
      ctx.addIssue({ code: z.ZodIssueCode.custom });
      return z.NEVER;
    }
    return parsed;
  });

const emailField = z
  .string()
  .trim()
  .max(200)
  .email()
  .nullable()
  .optional()
  .or(z.literal("").transform(() => null));

const publicBodySchema = z
  .object({
    patientName: z.string().trim().min(1).max(80),
    phone: z.string().trim().max(30).nullable().optional(),
    email: emailField,
    serviceId: z.string().uuid().optional(),
    homeServiceId: z.string().uuid().optional(),
    chamberId: z.string().uuid().nullable().optional(),
    appointmentDate: dateField,
    appointmentTime: timeField,
    notes: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

const clinicBodySchema = z
  .object({
    patientName: z.string().trim().min(1).max(80),
    phone: z.string().trim().max(30).nullable().optional(),
    email: emailField,
    serviceId: z.string().uuid().optional(),
    homeServiceId: z.string().uuid().optional(),
    chamberId: z.string().uuid().nullable().optional(),
    appointmentDate: dateField,
    appointmentTime: optionalTime,
    status: z.enum(["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED"]).optional(),
    notes: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

const clinicUpdateSchema = clinicBodySchema.partial();

const slotsQuerySchema = z.object({
  date: dateField,
  chamberId: z.string().uuid().optional(),
});

const listQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  status: z.enum(["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(6),
});

function fail(locale, field) {
  const message =
    locale === "bn"
      ? field
        ? `${field} সঠিক নয়।`
        : "অ্যাপয়েন্টমেন্টের তথ্য সঠিক নয়।"
      : field
        ? `${field} is not valid.`
        : "Appointment details are not valid.";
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
  if (value === null) return null;
  const trimmed = String(value).trim();
  return trimmed || null;
}

function parsePublicBody(body, locale) {
  const parsed = publicBodySchema.safeParse(body || {});
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  const data = parsed.data;
  if (!data.serviceId && !data.homeServiceId) fail(locale, "serviceId");
  data.phone = blankToNull(data.phone);
  data.notes = blankToNull(data.notes);
  data.email = data.email || null;
  return data;
}

function parseClinicBody(body, locale, partial) {
  const parsed = (partial ? clinicUpdateSchema : clinicBodySchema).safeParse(body || {});
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  const data = parsed.data;
  if (!partial && !data.serviceId && !data.homeServiceId) fail(locale, "serviceId");
  if (data.phone !== undefined) data.phone = blankToNull(data.phone);
  if (data.notes !== undefined) data.notes = blankToNull(data.notes);
  if (data.email !== undefined) data.email = data.email || null;
  return data;
}

function parseSlotsQuery(query, locale) {
  const parsed = slotsQuerySchema.safeParse(query || {});
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  return parsed.data;
}

function parseListQuery(query, locale) {
  const parsed = listQuerySchema.safeParse(query || {});
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  return parsed.data;
}

module.exports = { parsePublicBody, parseClinicBody, parseSlotsQuery, parseListQuery, parseClock };
