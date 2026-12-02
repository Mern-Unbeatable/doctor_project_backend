const { z } = require("zod");
const { HttpError } = require("../../shared/http/errors");
const { localizedStringSchema } = require("../../shared/localized");

const DAYS = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
const PLACEMENTS = ["CONTACT", "FOOTER"];
const NETWORKS = ["X", "FACEBOOK", "INSTAGRAM", "YOUTUBE", "LINKEDIN", "WHATSAPP", "TIKTOK", "OTHER"];

function hasText(value) {
  return Boolean(value && ((value.en && value.en.trim()) || (value.bn && value.bn.trim())));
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

const textField = localizedStringSchema.refine(hasText);

const clockField = z.string().trim().max(11).transform((value, ctx) => {
  if (!value) return "";
  const parsed = parseClock(value);
  if (!parsed) {
    ctx.addIssue({ code: "custom" });
    return z.NEVER;
  }
  return parsed;
});

const settingsSchema = z
  .object({
    clinicEmail: z
      .string()
      .trim()
      .max(200)
      .refine((value) => value === "" || z.string().email().safeParse(value).success),
    clinicPhone: z.string().trim().max(30),
    onlineFeeText: z.string().trim().max(40),
    onlineOpenDays: z
      .array(z.enum(DAYS))
      .max(7)
      .transform((days) => DAYS.filter((day) => days.includes(day))),
    onlineOpensAt: clockField,
    onlineClosesAt: clockField,
    addresses: z.array(z.object({ line: textField }).strict()).max(10),
    openingHours: z
      .array(
        z
          .object({
            daysLabel: textField,
            hoursLabel: textField,
          })
          .strict(),
      )
      .max(14),
    appointmentTimings: z
      .array(
        z
          .object({
            daysLabel: textField,
            placeLabel: textField,
            timingLabel: textField,
          })
          .strict(),
      )
      .max(20),
    socialLinks: z
      .array(
        z
          .object({
            placement: z.enum(PLACEMENTS),
            network: z.enum(NETWORKS),
            label: textField,
            url: z.string().trim().url().max(500),
          })
          .strict(),
      )
      .max(20),
  })
  .strict()
  .superRefine((value, ctx) => {
    const opens = value.onlineOpensAt;
    const closes = value.onlineClosesAt;
    if ((opens && !closes) || (!opens && closes) || (opens && closes && closes <= opens)) {
      ctx.addIssue({ code: "custom", path: ["onlineClosesAt"] });
    }
  });

const settingsUpdateSchema = z
  .object({
    clinicEmail: z
      .string()
      .trim()
      .max(200)
      .refine((value) => value === "" || z.string().email().safeParse(value).success)
      .optional(),
    clinicPhone: z.string().trim().max(30).optional(),
    onlineFeeText: z.string().trim().max(40).optional(),
    onlineOpenDays: z
      .array(z.enum(DAYS))
      .max(7)
      .transform((days) => DAYS.filter((day) => days.includes(day)))
      .optional(),
    onlineOpensAt: clockField.optional(),
    onlineClosesAt: clockField.optional(),
    addresses: z.array(z.object({ line: textField }).strict()).max(10).optional(),
    openingHours: z
      .array(
        z
          .object({
            daysLabel: textField,
            hoursLabel: textField,
          })
          .strict(),
      )
      .max(14)
      .optional(),
    appointmentTimings: z
      .array(
        z
          .object({
            daysLabel: textField,
            placeLabel: textField,
            timingLabel: textField,
          })
          .strict(),
      )
      .max(20)
      .optional(),
    socialLinks: z
      .array(
        z
          .object({
            placement: z.enum(PLACEMENTS),
            network: z.enum(NETWORKS),
            label: textField,
            url: z.string().trim().url().max(500),
          })
          .strict(),
      )
      .max(20)
      .optional(),
  })
  .strict();

function fail(locale, field) {
  const message =
    locale === "bn"
      ? field
        ? `${field} সঠিক নয়।`
        : "ক্লিনিক সেটিংস সঠিক নয়।"
      : field
        ? `${field} is not valid.`
        : "Clinic settings are not valid.";
  throw new HttpError(400, message);
}

function fieldName(issue) {
  if (!issue) return "";
  if (issue.path && issue.path.length) return issue.path.join(".");
  if (issue.keys && issue.keys.length) return issue.keys.join(", ");
  return "";
}

function parseSettings(body, locale, partial) {
  const parsed = (partial ? settingsUpdateSchema : settingsSchema).safeParse(body || {});
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  return parsed.data;
}

module.exports = { parseSettings };
