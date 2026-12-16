const { z } = require("zod");
const { HttpError } = require("../../shared/http/errors");
const { PERMISSIONS } = require("../../shared/constants/permissions");

const AREAS = PERMISSIONS.map((item) => item.area);

const chamberField = z
  .union([z.string().uuid(), z.literal(""), z.null()])
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined;
    if (value === null || value === "") return null;
    return value;
  });

const emailField = z
  .union([z.string().trim().email().max(200), z.literal(""), z.null()])
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined;
    if (value === null || value === "") return null;
    return value;
  });

const createSchema = z
  .object({
    fullName: z.string().trim().min(1).max(120),
    phone: z.string().trim().min(6).max(30),
    email: emailField,
    chamberId: chamberField,
  })
  .strict();

const updateSchema = z
  .object({
    fullName: z.string().trim().min(1).max(120).optional(),
    phone: z.string().trim().min(6).max(30).optional(),
    email: emailField,
    chamberId: chamberField,
  })
  .strict();

const permissionsSchema = z
  .object({
    permissions: z
      .array(
        z
          .object({
            area: z.enum(AREAS),
            allowed: z.boolean(),
          })
          .strict(),
      )
      .length(AREAS.length),
  })
  .strict();

const statusSchema = z
  .object({
    status: z
      .string()
      .trim()
      .transform((value, ctx) => {
        const key = value.toLowerCase();
        if (key === "active") return "ACTIVE";
        if (key === "inactive") return "INACTIVE";
        ctx.addIssue({ code: z.ZodIssueCode.custom });
        return z.NEVER;
      }),
  })
  .strict();

function fail(locale, field) {
  const message =
    locale === "bn"
      ? field
        ? `${field} সঠিক নয়।`
        : "কম্পাউন্ডারের তথ্য সঠিক নয়।"
      : field
        ? `${field} is not valid.`
        : "Compounder details are not valid.";
  throw new HttpError(400, message);
}

function fieldName(issue) {
  if (!issue) return "";
  if (issue.path && issue.path.length) return issue.path.join(".");
  if (issue.keys && issue.keys.length) return issue.keys.join(", ");
  return "";
}

function parseCreate(body, locale) {
  const parsed = createSchema.safeParse(body || {});
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  return parsed.data;
}

function parseUpdate(body, locale) {
  const parsed = updateSchema.safeParse(body || {});
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  return parsed.data;
}

function parsePermissions(body, locale) {
  const parsed = permissionsSchema.safeParse(body || {});
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]) || "permissions");
  return parsed.data;
}

function parseStatus(body, locale) {
  const parsed = statusSchema.safeParse(body || {});
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  return parsed.data;
}

module.exports = { parseCreate, parseUpdate, parsePermissions, parseStatus };
