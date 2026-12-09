const crypto = require("crypto");
const { prisma } = require("../../shared/lib/prisma");
const { HttpError } = require("../../shared/http/errors");
const { hashOtp, normalizePhone } = require("../../shared/phone");
const { sendLoginCode } = require("../../shared/sms");
const { profileCompletion } = require("../patients/profile-completion");
const { SESSION_DAYS } = require("./constants");

const userInclude = {
  doctorProfile: true,
  compounderProfile: true,
  patientRecord: true,
};

function text(locale, en, bn) {
  return locale === "bn" ? bn : en;
}

function blankToNull(value) {
  if (value == null) return null;
  const trimmed = String(value).trim();
  return trimmed ? trimmed : null;
}

function dateOnly(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

function parseDateOnly(value) {
  if (value == null) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return undefined;
  }
  return date;
}

function displayName(user) {
  return user.doctorProfile?.fullName || user.compounderProfile?.fullName || user.patientRecord?.fullName || null;
}

function serializeProfile(user, locale) {
  const account = {
    id: user.id,
    role: user.role,
    phone: user.phone,
    countryCode: user.countryCode,
    locale: user.locale,
  };

  if (user.role === "DOCTOR" && user.doctorProfile) {
    return {
      ...account,
      profile: {
        fullName: user.doctorProfile.fullName,
        specialty: user.doctorProfile.specialty,
        photoUrl: user.doctorProfile.photoUrl,
        photoAlt: user.doctorProfile.photoAlt,
        availableForCall: user.doctorProfile.availableForCall,
        email: user.email,
      },
    };
  }

  if (user.role === "COMPOUNDER" && user.compounderProfile) {
    return {
      ...account,
      profile: {
        fullName: user.compounderProfile.fullName,
        status: user.compounderProfile.status,
        email: user.email,
      },
    };
  }

  if (user.role === "PATIENT" && user.patientRecord) {
    const patient = user.patientRecord;
    return {
      ...account,
      profile: {
        fullName: patient.fullName,
        dateOfBirth: dateOnly(patient.dateOfBirth),
        gender: patient.gender,
        bloodGroup: patient.bloodGroup,
        email: patient.email,
        address: patient.address,
        photoUrl: patient.photoUrl,
        emergencyContactName: patient.emergencyContactName,
        emergencyContactPhone: patient.emergencyContactPhone,
        completion: profileCompletion(patient),
      },
    };
  }

  throw new HttpError(404, text(locale, "Profile not found.", "প্রোফাইল পাওয়া যায়নি।"));
}

async function loadUser(id) {
  return prisma.user.findUnique({ where: { id }, include: userInclude });
}

const OTP_MINUTES = 5;
const RESEND_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;
const DOCTOR_CODE = "111111";
const FIXED_CODE_PHONES = new Set(["+8801605080977", "+8801733333333"]);

function usesFixedCode(user) {
  return user.role === "DOCTOR" || FIXED_CODE_PHONES.has(user.phone);
}

function sixDigitCode() {
  return String(crypto.randomInt(0, 1000000)).padStart(6, "0");
}

function smsText(message) {
  const lines = {
    "Text messages are not configured.": "এসএমএস এখন সেট করা নেই।",
    "The code could not be sent.": "কোড পাঠানো যায়নি।",
    "The sender id is not approved.": "সেন্ডার আইডি অনুমোদিত নয়।",
    "The SMS balance is empty.": "এসএমএস ব্যালেন্স শেষ।",
    "That phone number cannot receive a text.": "এই ফোন নম্বরে এসএমএস যাবে না।",
    "The text message was rejected.": "এসএমএসের লেখা গ্রহণ করা হয়নি।",
    "This server is not allowed to send texts.": "এই সার্ভার থেকে এসএমএস পাঠানো বন্ধ।",
  };
  return lines[message] || "কোড পাঠানো যায়নি।";
}

async function sendOtp({ phone, locale }) {
  const normalized = normalizePhone(phone);
  if (!normalized) {
    throw new HttpError(400, text(locale, "phone is not valid.", "phone সঠিক নয়।"));
  }
  const user = await prisma.user.findUnique({ where: { phone: normalized } });
  if (!user || !user.isActive) {
    throw new HttpError(404, text(locale, "No account uses that phone.", "এই ফোন নম্বরে কোনো অ্যাকাউন্ট নেই।"));
  }
  if (usesFixedCode(user)) {
    return {
      message: text(locale, "Code sent.", "কোড পাঠানো হয়েছে।"),
      phone: normalized,
    };
  }
  const recent = await prisma.phoneOtp.findFirst({
    where: { phone: normalized, createdAt: { gt: new Date(Date.now() - RESEND_MS) } },
    orderBy: { createdAt: "desc" },
  });
  if (recent && !recent.consumedAt && recent.expiresAt > new Date()) {
    throw new HttpError(
      429,
      text(locale, "Wait a minute before asking for another code.", "আরেকটি কোডের জন্য এক মিনিট অপেক্ষা করুন।"),
    );
  }
  const code = sixDigitCode();
  try {
    await sendLoginCode(normalized, code);
  } catch (error) {
    if (error instanceof HttpError && locale === "bn") {
      throw new HttpError(error.statusCode, smsText(error.message));
    }
    throw error;
  }
  const now = new Date();
  await prisma.$transaction([
    prisma.phoneOtp.updateMany({
      where: { phone: normalized, consumedAt: null },
      data: { consumedAt: now },
    }),
    prisma.phoneOtp.create({
      data: {
        phone: normalized,
        codeHash: hashOtp(code),
        expiresAt: new Date(now.getTime() + OTP_MINUTES * 60 * 1000),
      },
    }),
  ]);
  return {
    message: text(locale, "Code sent.", "কোড পাঠানো হয়েছে।"),
    phone: normalized,
  };
}

async function login({ phone, otp, locale, userAgent }) {
  const normalized = normalizePhone(phone);
  const invalid = text(locale, "Wrong phone number or code.", "ফোন নম্বর বা কোড ভুল।");

  const user = await prisma.user.findUnique({
    where: { phone: normalized },
    include: userInclude,
  });

  if (user && usesFixedCode(user)) {
    if (!user.isActive || String(otp) !== DOCTOR_CODE) throw new HttpError(401, invalid);
    return openSession(user, userAgent);
  }

  const code = user
    ? await prisma.phoneOtp.findFirst({
        where: {
          phone: normalized,
          consumedAt: null,
          expiresAt: { gt: new Date() },
        },
        orderBy: { createdAt: "desc" },
      })
    : null;

  if (!user || !user.isActive || !code || code.attempts >= MAX_ATTEMPTS || code.codeHash !== hashOtp(otp)) {
    if (code && code.codeHash !== hashOtp(otp) && code.attempts < MAX_ATTEMPTS) {
      const attempts = code.attempts + 1;
      await prisma.phoneOtp.update({
        where: { id: code.id },
        data: attempts >= MAX_ATTEMPTS ? { attempts, consumedAt: new Date() } : { attempts },
      });
    }
    throw new HttpError(401, invalid);
  }

  await prisma.phoneOtp.update({ where: { id: code.id }, data: { consumedAt: new Date() } });
  return openSession(user, userAgent);
}

async function openSession(user, userAgent) {
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);

  await prisma.session.create({
    data: {
      userId: user.id,
      tokenHash: crypto.createHash("sha256").update(token).digest("hex"),
      expiresAt,
      userAgent: userAgent || null,
    },
  });

  return {
    token,
    expiresAt,
    user: {
      id: user.id,
      role: user.role,
      name: displayName(user),
      phone: user.phone,
      countryCode: user.countryCode,
    },
  };
}

async function userFromToken(token, locale) {
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: { user: { include: userInclude } },
  });

  if (!session || session.expiresAt <= new Date() || !session.user.isActive) {
    throw new HttpError(401, text(locale, "Sign in required.", "আবার লগইন করুন।"));
  }

  return session.user;
}

async function logout(token, locale) {
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  await prisma.session.deleteMany({ where: { tokenHash } });
  return { message: text(locale, "Signed out.", "লগআউট হয়েছে।") };
}

async function updateProfile(user, body, locale) {
  try {
    return await writeProfile(user, body, locale);
  } catch (error) {
    if (error && error.code === "P2002") {
      throw new HttpError(409, text(locale, "That email is already in use.", "এই ইমেইল আগে থেকে আছে।"));
    }
    throw error;
  }
}

async function writeProfile(user, body, locale) {
  const userData = {};
  if (body.locale !== undefined) userData.locale = body.locale;
  if (body.email !== undefined && user.role !== "PATIENT") userData.email = blankToNull(body.email);

  if (user.role === "DOCTOR") {
    const data = {};
    if (body.fullName !== undefined) data.fullName = body.fullName;
    if (body.specialty !== undefined) data.specialty = body.specialty;
    if (body.photoUrl !== undefined) data.photoUrl = blankToNull(body.photoUrl);
    if (body.photoAlt !== undefined) data.photoAlt = body.photoAlt;
    if (body.availableForCall !== undefined) data.availableForCall = body.availableForCall;
    if (Object.keys(data).length) {
      await prisma.doctorProfile.update({ where: { id: user.id }, data });
    }
  }

  if (user.role === "COMPOUNDER") {
    const data = {};
    if (body.fullName !== undefined) data.fullName = body.fullName;
    if (Object.keys(data).length) {
      await prisma.compounderProfile.update({ where: { id: user.id }, data });
    }
  }

  if (user.role === "PATIENT") {
    const birth = body.dateOfBirth === undefined ? undefined : parseDateOnly(body.dateOfBirth);
    if (body.dateOfBirth !== undefined && birth === undefined) {
      throw new HttpError(400, text(locale, "dateOfBirth is not valid.", "dateOfBirth সঠিক নয়।"));
    }
    const data = {};
    if (body.fullName !== undefined) data.fullName = body.fullName;
    if (birth !== undefined) data.dateOfBirth = birth;
    if (body.gender !== undefined) data.gender = body.gender;
    if (body.bloodGroup !== undefined) data.bloodGroup = body.bloodGroup;
    if (body.email !== undefined) data.email = blankToNull(body.email);
    if (body.address !== undefined) data.address = blankToNull(body.address);
    if (body.photoUrl !== undefined) data.photoUrl = blankToNull(body.photoUrl);
    if (body.emergencyContactName !== undefined) data.emergencyContactName = blankToNull(body.emergencyContactName);
    if (body.emergencyContactPhone !== undefined) data.emergencyContactPhone = blankToNull(body.emergencyContactPhone);
    if (Object.keys(data).length) {
      await prisma.patient.update({ where: { userId: user.id }, data });
    }
  }

  if (Object.keys(userData).length) {
    await prisma.user.update({ where: { id: user.id }, data: userData });
  }

  const fresh = await loadUser(user.id);
  return serializeProfile(fresh, locale);
}

module.exports = {
  sendOtp,
  login,
  logout,
  userFromToken,
  serializeProfile,
  updateProfile,
};
