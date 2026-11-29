const { z } = require("zod");

const LOCALES = ["en", "bn"];

const localizedStringSchema = z.object({
  en: z.string(),
  bn: z.string(),
});

const localizedListSchema = z.array(localizedStringSchema);

function emptyLocalized(value = "") {
  return { en: value, bn: value };
}

function pickLocalized(value, locale) {
  if (!value) return "";
  const selected = value[locale] && value[locale].trim();
  if (selected) return selected;
  return (value.en && value.en.trim()) || (value.bn && value.bn.trim()) || "";
}

module.exports = {
  LOCALES,
  localizedStringSchema,
  localizedListSchema,
  emptyLocalized,
  pickLocalized,
};
