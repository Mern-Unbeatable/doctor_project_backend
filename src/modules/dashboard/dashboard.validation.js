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

const querySchema = z.object({
  date: z
    .string()
    .trim()
    .optional()
    .transform((value, ctx) => {
      if (value === undefined || value === "") return undefined;
      const parsed = parseDate(value);
      if (!parsed) {
        ctx.addIssue({ code: z.ZodIssueCode.custom });
        return z.NEVER;
      }
      return parsed;
    }),
  appointmentId: z.string().uuid().optional(),
});

function fail(locale, field) {
  const message =
    locale === "bn"
      ? field
        ? `${field} সঠিক নয়।`
        : "ড্যাশবোর্ডের তথ্য সঠিক নয়।"
      : field
        ? `${field} is not valid.`
        : "Dashboard details are not valid.";
  throw new HttpError(400, message);
}

function fieldName(issue) {
  if (!issue) return "";
  if (issue.path && issue.path.length) return issue.path.join(".");
  if (issue.keys && issue.keys.length) return issue.keys.join(", ");
  return "";
}

function parseDashboardQuery(query, locale) {
  const parsed = querySchema.safeParse(query || {});
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  return parsed.data;
}

module.exports = { parseDashboardQuery };
