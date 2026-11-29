function queryLang(value) {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  return undefined;
}

function resolveLocale(req) {
  const lang = queryLang(req.query.lang);
  if (lang === "bn" || lang === "en") return lang;

  const header = (req.header("accept-language") || "").toLowerCase();
  if (header.startsWith("bn")) return "bn";
  return "en";
}

function localeMiddleware(req, _res, next) {
  req.locale = resolveLocale(req);
  next();
}

module.exports = { resolveLocale, localeMiddleware };
