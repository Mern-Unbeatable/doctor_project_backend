const { z } = require("zod");
const { HttpError } = require("../../shared/http/errors");

const PERIODS = {
  today: "today",
  week: "week",
  month: "month",
  "last 7 days": "week",
  "this month": "month",
};

const querySchema = z.object({
  chamberId: z
    .string()
    .trim()
    .optional()
    .transform((value, ctx) => {
      if (value === undefined || value === "") return undefined;
      if (value.toLowerCase() === "online") return "online";
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
        return value;
      }
      ctx.addIssue({ code: z.ZodIssueCode.custom });
      return z.NEVER;
    }),
  period: z
    .string()
    .trim()
    .optional()
    .transform((value, ctx) => {
      if (value === undefined || value === "") return "month";
      const period = PERIODS[value.toLowerCase()];
      if (!period) {
        ctx.addIssue({ code: z.ZodIssueCode.custom });
        return z.NEVER;
      }
      return period;
    }),
});

function fail(locale, field) {
  const message =
    locale === "bn"
      ? field
        ? `${field} সঠিক নয়।`
        : "হিসাবের তথ্য সঠিক নয়।"
      : field
        ? `${field} is not valid.`
        : "Finance details are not valid.";
  throw new HttpError(400, message);
}

function fieldName(issue) {
  if (!issue) return "";
  if (issue.path && issue.path.length) return issue.path.join(".");
  if (issue.keys && issue.keys.length) return issue.keys.join(", ");
  return "";
}

function parseFinanceQuery(query, locale) {
  const parsed = querySchema.safeParse(query || {});
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  return parsed.data;
}

module.exports = { parseFinanceQuery };
