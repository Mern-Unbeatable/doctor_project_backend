const { z } = require("zod");
const { HttpError } = require("../../shared/http/errors");

const TYPE_LABELS = {
  prescription: "PRESCRIPTION",
  "medical report": "MEDICAL_REPORT",
  medical_report: "MEDICAL_REPORT",
  document: "DOCUMENT",
  "document image": "DOCUMENT_IMAGE",
  document_image: "DOCUMENT_IMAGE",
};

const sendSchema = z
  .object({
    patientId: z.string().uuid().optional(),
    name: z.string().trim().min(1).max(200),
    type: z
      .string()
      .trim()
      .transform((value, ctx) => {
        const key = value.toLowerCase();
        const mapped = TYPE_LABELS[key] || value.toUpperCase();
        if (!["PRESCRIPTION", "MEDICAL_REPORT", "DOCUMENT", "DOCUMENT_IMAGE"].includes(mapped)) {
          ctx.addIssue({ code: z.ZodIssueCode.custom });
          return z.NEVER;
        }
        return mapped;
      }),
  })
  .strict();

const listQuerySchema = z.object({
  patientId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

function fail(locale, field) {
  const message =
    locale === "bn"
      ? field
        ? `${field} সঠিক নয়।`
        : "ডকুমেন্টের তথ্য সঠিক নয়।"
      : field
        ? `${field} is not valid.`
        : "Document details are not valid.";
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

module.exports = { parseSend, parseListQuery };
