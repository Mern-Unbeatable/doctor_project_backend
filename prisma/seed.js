const { PrismaClient } = require("@prisma/client");
const { defaultPermissionRows } = require("../src/shared/constants/permissions");
const { hashOtp, normalizePhone } = require("../src/shared/phone");

const prisma = new PrismaClient();

const OTP = "111111";
const COUNTRY_CODE = "+880";

const doctor = {
  role: "DOCTOR",
  name: "Dr. Kalam",
  phone: "01712345678",
  specialty: "Medicine Specialist",
};

const patient = {
  role: "PATIENT",
  name: "Salam",
  phone: "01733333333",
};

const compounder = {
  role: "COMPOUNDER",
  name: "Compounder",
  phone: "01722222222",
};

function otpExpiry() {
  const expiresAt = new Date();
  expiresAt.setFullYear(expiresAt.getFullYear() + 10);
  return expiresAt;
}

async function upsertUser(account) {
  const phone = normalizePhone(account.phone);
  return prisma.user.upsert({
    where: { phone },
    update: {
      role: account.role,
      countryCode: COUNTRY_CODE,
      isActive: true,
    },
    create: {
      role: account.role,
      phone,
      countryCode: COUNTRY_CODE,
      isActive: true,
    },
  });
}

async function replaceOtp(phone) {
  const normalized = normalizePhone(phone);
  await prisma.phoneOtp.deleteMany({ where: { phone: normalized } });
  await prisma.phoneOtp.create({
    data: {
      phone: normalized,
      codeHash: hashOtp(OTP),
      expiresAt: otpExpiry(),
    },
  });
}

async function main() {
  const doctorUser = await upsertUser(doctor);
  await prisma.doctorProfile.upsert({
    where: { id: doctorUser.id },
    update: { fullName: doctor.name, specialty: doctor.specialty },
    create: {
      id: doctorUser.id,
      fullName: doctor.name,
      specialty: doctor.specialty,
    },
  });
  await replaceOtp(doctor.phone);

  const patientUser = await upsertUser(patient);
  const patientPhone = normalizePhone(patient.phone);
  await prisma.patient.upsert({
    where: { userId: patientUser.id },
    update: {
      doctorId: doctorUser.id,
      fullName: patient.name,
      phone: patientPhone,
    },
    create: {
      doctorId: doctorUser.id,
      userId: patientUser.id,
      fullName: patient.name,
      phone: patientPhone,
    },
  });
  await replaceOtp(patient.phone);

  const compounderUser = await upsertUser(compounder);
  await prisma.compounderProfile.upsert({
    where: { id: compounderUser.id },
    update: {
      doctorId: doctorUser.id,
      fullName: compounder.name,
      status: "ACTIVE",
    },
    create: {
      id: compounderUser.id,
      doctorId: doctorUser.id,
      fullName: compounder.name,
      status: "ACTIVE",
    },
  });

  for (const row of defaultPermissionRows()) {
    await prisma.compounderPermission.upsert({
      where: {
        compounderId_area: {
          compounderId: compounderUser.id,
          area: row.area,
        },
      },
      update: { allowed: row.allowed },
      create: {
        compounderId: compounderUser.id,
        area: row.area,
        allowed: row.allowed,
      },
    });
  }
  await replaceOtp(compounder.phone);

  console.log("Login seed ready. OTP for every account is 111111.");
  console.log(`Doctor ${doctor.name} ${doctor.phone}`);
  console.log(`Patient ${patient.name} ${patient.phone}`);
  console.log(`Compounder ${compounder.phone}`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
