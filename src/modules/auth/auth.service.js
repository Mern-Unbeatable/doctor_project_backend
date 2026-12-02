const crypto = require("crypto");
const { prisma } = require("../../shared/lib/prisma");
const { HttpError } = require("../../shared/http/errors");
const { hashOtp, normalizePhone } = require("../../shared/phone");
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

async function login({ phone, otp, locale, userAgent }) {
  const normalized = normalizePhone(phone);
  const invalid = text(locale, "Wrong phone number or code.", "ফোন নম্বর বা কোড ভুল।");

  const user = await prisma.user.findUnique({
    where: { phone: normalized },
    include: userInclude,
  });

  const code = user
    ? await prisma.phoneOtp.findFirst({
        where: {
          phone: normalized,
          codeHash: hashOtp(otp),
          consumedAt: null,
          expiresAt: { gt: new Date() },
        },
        orderBy: { createdAt: "desc" },
      })
    : null;

  if (!user || !user.isActive || !code) {
    throw new HttpError(401, invalid);
  }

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
  login,
  logout,
  userFromToken,
  serializeProfile,
  updateProfile,
};
