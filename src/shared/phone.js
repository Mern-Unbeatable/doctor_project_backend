const crypto = require("crypto");

function normalizePhone(input) {
  const digits = String(input || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("880")) return `+${digits}`;
  if (digits.startsWith("0")) return `+880${digits.slice(1)}`;
  return `+${digits}`;
}

function hashOtp(code) {
  return crypto.createHash("sha256").update(String(code)).digest("hex");
}

module.exports = { normalizePhone, hashOtp };
