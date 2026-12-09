const { env } = require("../config/env");
const { HttpError } = require("./http/errors");

function configured() {
  return Boolean(env.BULKSMSBD_API_KEY && env.BULKSMSBD_SENDER_ID);
}

function failure(body) {
  const code = String((body && (body.response_code || body.code)) || body || "").trim();
  const text = typeof body === "string" ? body : JSON.stringify(body || {});
  if (code === "202" || /submitted successfully/i.test(text)) return null;
  if (code === "1002") return "The sender id is not approved.";
  if (code === "1007") return "The SMS balance is empty.";
  if (code === "1012") return "That phone number cannot receive a text.";
  if (code === "1019") return "The text message was rejected.";
  if (/whitelist/i.test(text)) return "This server is not allowed to send texts.";
  return "The code could not be sent.";
}

async function sendLoginCode(phone, code) {
  if (!configured()) {
    throw new HttpError(503, "Text messages are not configured.");
  }
  const number = String(phone || "").replace(/\D/g, "");
  const body = new URLSearchParams({
    api_key: env.BULKSMSBD_API_KEY,
    type: "text",
    number,
    senderid: env.BULKSMSBD_SENDER_ID,
    message: `${env.BULKSMSBD_SENDER_ID} OTP is ${code}`,
  });
  let response;
  try {
    response = await fetch("https://bulksmsbd.net/api/smsapi", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
  } catch {
    throw new HttpError(502, "The code could not be sent.");
  }
  const raw = await response.text();
  let parsed = raw;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = raw;
  }
  const message = failure(parsed);
  if (message) throw new HttpError(502, message);
}

module.exports = { configured, sendLoginCode };
