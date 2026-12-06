const { z } = require("zod");
const { HttpError } = require("../../shared/http/errors");
const { localizedStringSchema } = require("../../shared/localized");

function hasText(value) {
  return Boolean(value && ((value.en && value.en.trim()) || (value.bn && value.bn.trim())));
}

const textField = localizedStringSchema.refine(hasText);
const optionalText = localizedStringSchema.nullable().optional();

function youtubeId(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  if (host === "youtu.be") {
    const id = url.pathname.split("/").filter(Boolean)[0];
    return id && /^[\w-]{6,20}$/.test(id) ? id : null;
  }
  if (host !== "youtube.com" && host !== "m.youtube.com") return null;
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts[0] === "watch") {
    const id = url.searchParams.get("v");
    return id && /^[\w-]{6,20}$/.test(id) ? id : null;
  }
  if (["shorts", "embed", "live"].includes(parts[0]) && parts[1] && /^[\w-]{6,20}$/.test(parts[1])) {
    return parts[1];
  }
  return null;
}

const youtubeField = z
  .string()
  .trim()
  .max(500)
  .refine((value) => Boolean(youtubeId(value)));

const videoBodySchema = z
  .object({
    title: textField,
    youtubeUrl: youtubeField,
    imageAlt: optionalText,
  })
  .strict();

const videoUpdateSchema = z
  .object({
    title: textField.optional(),
    youtubeUrl: youtubeField.optional(),
    imageAlt: optionalText,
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
        : "স্বাস্থ্য ভিডিওর তথ্য সঠিক নয়।"
      : field
        ? `${field} is not valid.`
        : "Health video details are not valid.";
  throw new HttpError(400, message);
}

function fieldName(issue) {
  if (!issue) return "";
  if (issue.path && issue.path.length) return issue.path.join(".");
  if (issue.keys && issue.keys.length) return issue.keys.join(", ");
  return "";
}

function unwrap(body) {
  const source = body && typeof body === "object" ? { ...body } : {};
  for (const key of ["title", "imageAlt"]) {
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

function blankToNull(value) {
  if (value === undefined) return undefined;
  if (!value || !hasText(value)) return null;
  return value;
}

function parseVideoBody(body, locale, partial) {
  const parsed = (partial ? videoUpdateSchema : videoBodySchema).safeParse(unwrap(body));
  if (!parsed.success) fail(locale, fieldName(parsed.error.issues[0]));
  const data = parsed.data;
  data.imageAlt = blankToNull(data.imageAlt);
  return data;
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

module.exports = { parseVideoBody, parseListQuery, parseMove, youtubeId };
