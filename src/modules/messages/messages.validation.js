const { z } = require("zod");
const { HttpError } = require("../../shared/http/errors");

const sendSchema = z
  .object({
    body: z.string().trim().min(1).max(4000),
    patientId: z.string().uuid().optional(),
    conversationId: z.string().uuid().optional(),
  })
  .strict();

const listQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
});

const callCardSchema = z
  .object({
    mode: z
      .string()
      .trim()
      .transform((value, ctx) => {
        const key = value.toLowerCase();
        if (key === "audio" || key === "phone") return "audio";
        if (key === "video") return "video";
        ctx.addIssue({ code: z.ZodIssueCode.custom });
        return z.NEVER;
      }),
    durationSec: z.coerce.number().int().min(0).max(86400),
    patientId: z.string().uuid().optional(),
    conversationId: z.string().uuid().optional(),
  })
  .strict();

const callSchema = z
  .object({
    kind: z
      .string()
      .trim()
      .transform((value, ctx) => {
        const key = value.toLowerCase();
        if (key === "audio" || key === "phone") return "audio";
        if (key === "video") return "video";
        ctx.addIssue({ code: z.ZodIssueCode.custom });
        return z.NEVER;
      }),
    patientId: z.string().uuid().optional(),
    conversationId: z.string().uuid().optional(),
  })
  .strict();

function fail(locale, field) {
  const message =
    locale === "bn"
      ? field
        ? `${field} সঠিক নয়।`
        : "বার্তা সঠিক নয়।"
      : field
        ? `${field} is not valid.`
        : "Message is not valid.";
  throw new HttpError(400, message);
}

function fieldName(issue) {
  if (!issue) return "";
  if (issue.path && issue.path.length) return issue.path.join(".");
  if (issue.keys && issue.keys.length) return issue.keys.join(", ");
  return "";
}

function parseSend(body, locale) {
  const parsed = sendSchema.safeParse(body || {});
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  return parsed.data;
}

function parseListQuery(query, locale) {
  const parsed = listQuerySchema.safeParse(query || {});
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  return parsed.data;
}

function parseCallCard(body, locale) {
  const parsed = callCardSchema.safeParse(body || {});
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  return parsed.data;
}

function parseCall(body, locale) {
  const parsed = callSchema.safeParse(body || {});
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  return parsed.data;
}

module.exports = { parseSend, parseListQuery, parseCall, parseCallCard };
