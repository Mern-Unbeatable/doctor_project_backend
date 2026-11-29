-- CreateEnum
CREATE TYPE "Locale" AS ENUM ('EN', 'BN');

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('DOCTOR', 'PATIENT', 'COMPOUNDER');

-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE', 'OTHER');

-- CreateEnum
CREATE TYPE "BloodGroup" AS ENUM ('A_POSITIVE', 'A_NEGATIVE', 'B_POSITIVE', 'B_NEGATIVE', 'AB_POSITIVE', 'AB_NEGATIVE', 'O_POSITIVE', 'O_NEGATIVE');

-- CreateEnum
CREATE TYPE "DayOfWeek" AS ENUM ('SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY');

-- CreateEnum
CREATE TYPE "ConsultationType" AS ENUM ('OFFLINE', 'ONLINE');

-- CreateEnum
CREATE TYPE "CompounderStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "PermissionArea" AS ENUM ('DASHBOARD', 'APPOINTMENTS', 'PATIENTS', 'PATIENT_CARE', 'NOTIFICATIONS', 'ABOUT', 'PUBLICATIONS', 'SERVICES', 'EXPERTISE', 'FEES', 'PRACTICE_INFO', 'MESSAGES', 'FINANCE', 'CLINIC_SETTINGS');

-- CreateEnum
CREATE TYPE "AppointmentStatus" AS ENUM ('PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AppointmentSource" AS ENUM ('WEBSITE', 'CLINIC');

-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('PRESCRIPTION', 'MEDICAL_REPORT', 'DOCUMENT', 'DOCUMENT_IMAGE');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('PRESCRIPTION_READY', 'APPOINTMENT', 'GENERAL');

-- CreateEnum
CREATE TYPE "IncomeChannel" AS ENUM ('CHAMBER', 'ONLINE');

-- CreateEnum
CREATE TYPE "BlogSectionKind" AS ENUM ('TEXT', 'LIST', 'IMAGE_LIST');

-- CreateEnum
CREATE TYPE "CaseStudyPlacement" AS ENUM ('MAIN', 'CLOSING');

-- CreateEnum
CREATE TYPE "ExpertiseSectionKind" AS ENUM ('TEXT', 'IMAGE_LIST');

-- CreateEnum
CREATE TYPE "SocialPlacement" AS ENUM ('CONTACT', 'FOOTER');

-- CreateEnum
CREATE TYPE "SocialNetwork" AS ENUM ('X', 'FACEBOOK', 'INSTAGRAM', 'YOUTUBE', 'LINKEDIN', 'WHATSAPP', 'TIKTOK', 'OTHER');

-- CreateTable
CREATE TABLE "Patient" (
    "id" UUID NOT NULL,
    "doctorId" UUID NOT NULL,
    "userId" UUID,
    "fullName" TEXT NOT NULL,
    "age" INTEGER,
    "dateOfBirth" DATE,
    "gender" "Gender",
    "bloodGroup" "BloodGroup",
    "phone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "emergencyContactName" TEXT,
    "emergencyContactPhone" TEXT,
    "photoUrl" TEXT,
    "mainCondition" TEXT,
    "consultationType" "ConsultationType" NOT NULL DEFAULT 'OFFLINE',
    "visitCount" INTEGER NOT NULL DEFAULT 0,
    "lastVisit" DATE,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Patient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Appointment" (
    "id" UUID NOT NULL,
    "doctorId" UUID NOT NULL,
    "patientId" UUID,
    "createdById" UUID,
    "patientName" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "serviceLabel" TEXT NOT NULL,
    "serviceId" UUID,
    "homeServiceId" UUID,
    "chamberId" UUID,
    "appointmentDate" DATE NOT NULL,
    "appointmentTime" TEXT,
    "status" "AppointmentStatus" NOT NULL DEFAULT 'PENDING',
    "source" "AppointmentSource" NOT NULL DEFAULT 'CLINIC',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Appointment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PatientDocument" (
    "id" UUID NOT NULL,
    "patientId" UUID NOT NULL,
    "uploadedById" UUID,
    "name" TEXT NOT NULL,
    "type" "DocumentType" NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PatientDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" UUID NOT NULL,
    "patientId" UUID NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" JSONB NOT NULL,
    "body" JSONB NOT NULL,
    "documentId" UUID,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Conversation" (
    "id" UUID NOT NULL,
    "doctorId" UUID NOT NULL,
    "patientId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Conversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Message" (
    "id" UUID NOT NULL,
    "conversationId" UUID NOT NULL,
    "senderId" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMP(3),

    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IncomeEntry" (
    "id" UUID NOT NULL,
    "doctorId" UUID NOT NULL,
    "createdById" UUID NOT NULL,
    "channel" "IncomeChannel" NOT NULL,
    "chamberId" UUID,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "occurredOn" DATE NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IncomeEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "role" "Role" NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "countryCode" TEXT,
    "passwordHash" TEXT,
    "locale" "Locale" NOT NULL DEFAULT 'EN',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DoctorProfile" (
    "id" UUID NOT NULL,
    "fullName" TEXT NOT NULL,
    "specialty" TEXT NOT NULL,
    "photoUrl" TEXT,
    "photoAlt" JSONB,
    "availableForCall" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DoctorProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompounderProfile" (
    "id" UUID NOT NULL,
    "doctorId" UUID NOT NULL,
    "fullName" TEXT NOT NULL,
    "status" "CompounderStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompounderProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompounderPermission" (
    "id" UUID NOT NULL,
    "compounderId" UUID NOT NULL,
    "area" "PermissionArea" NOT NULL,
    "allowed" BOOLEAN NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompounderPermission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PhoneOtp" (
    "id" UUID NOT NULL,
    "phone" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PhoneOtp_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClinicSettings" (
    "id" UUID NOT NULL,
    "doctorId" UUID NOT NULL,
    "clinicEmail" TEXT NOT NULL DEFAULT '',
    "clinicPhone" TEXT NOT NULL DEFAULT '',
    "onlineFeeText" TEXT NOT NULL DEFAULT '',
    "onlineOpenDays" "DayOfWeek"[] DEFAULT ARRAY[]::"DayOfWeek"[],
    "onlineOpensAt" TEXT NOT NULL DEFAULT '',
    "onlineClosesAt" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClinicSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClinicAddress" (
    "id" UUID NOT NULL,
    "settingsId" UUID NOT NULL,
    "line" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "sortOrder" INTEGER NOT NULL,

    CONSTRAINT "ClinicAddress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OpeningHourRow" (
    "id" UUID NOT NULL,
    "settingsId" UUID NOT NULL,
    "daysLabel" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "hoursLabel" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "sortOrder" INTEGER NOT NULL,

    CONSTRAINT "OpeningHourRow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppointmentTimingRow" (
    "id" UUID NOT NULL,
    "settingsId" UUID NOT NULL,
    "daysLabel" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "placeLabel" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "timingLabel" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "sortOrder" INTEGER NOT NULL,

    CONSTRAINT "AppointmentTimingRow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SocialLink" (
    "id" UUID NOT NULL,
    "settingsId" UUID NOT NULL,
    "placement" "SocialPlacement" NOT NULL,
    "network" "SocialNetwork" NOT NULL,
    "label" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "url" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,

    CONSTRAINT "SocialLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AboutPage" (
    "id" UUID NOT NULL,
    "doctorId" UUID NOT NULL,
    "pageTitle" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "firstParagraph" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "secondParagraph" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "heroImageUrl" TEXT,
    "heroImageAlt" JSONB,
    "educationHeading" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "educationIntro" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "educationImageUrl" TEXT,
    "educationImageAlt" JSONB,
    "qualifications" JSONB NOT NULL DEFAULT '[]',
    "expertiseHeading" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "expertiseIntro" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "expertiseImageUrl" TEXT,
    "expertiseImageAlt" JSONB,
    "expertiseItems" JSONB NOT NULL DEFAULT '[]',
    "whyHeading" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "whyLine1" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "whyLine2" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "treatmentHeading" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "treatmentBody" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "extraHeading" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "extraBody" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "extraImageUrl" TEXT,
    "extraImageAlt" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AboutPage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AboutWhyCard" (
    "id" UUID NOT NULL,
    "aboutPageId" UUID NOT NULL,
    "icon" TEXT NOT NULL,
    "title" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "text" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "sortOrder" INTEGER NOT NULL,

    CONSTRAINT "AboutWhyCard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BlogPost" (
    "id" UUID NOT NULL,
    "doctorId" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "titleBold" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "titleLight" JSONB,
    "publishedOn" DATE NOT NULL,
    "imageUrl" TEXT,
    "imageAlt" JSONB,
    "introduction" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BlogPost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BlogSection" (
    "id" UUID NOT NULL,
    "postId" UUID NOT NULL,
    "kind" "BlogSectionKind" NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "heading" JSONB,
    "body" JSONB,
    "items" JSONB,
    "imageUrl" TEXT,
    "imageAlt" JSONB,

    CONSTRAINT "BlogSection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthVideo" (
    "id" UUID NOT NULL,
    "doctorId" UUID NOT NULL,
    "title" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "youtubeUrl" TEXT NOT NULL,
    "imageUrl" TEXT,
    "imageAlt" JSONB,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HealthVideo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CaseStudy" (
    "id" UUID NOT NULL,
    "doctorId" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "title" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "imageUrl" TEXT,
    "imageAlt" JSONB,
    "treatmentHeading" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "treatmentLead" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "treatmentItems" JSONB NOT NULL DEFAULT '[]',
    "treatmentImageUrl" TEXT,
    "treatmentImageAlt" JSONB,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CaseStudy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CaseStudySection" (
    "id" UUID NOT NULL,
    "caseStudyId" UUID NOT NULL,
    "placement" "CaseStudyPlacement" NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "heading" JSONB,
    "body" JSONB,
    "items" JSONB,
    "imageUrl" TEXT,
    "imageAlt" JSONB,

    CONSTRAINT "CaseStudySection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Service" (
    "id" UUID NOT NULL,
    "doctorId" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "imageUrl" TEXT,
    "imageAlt" JSONB,
    "introduction" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "includedItems" JSONB NOT NULL DEFAULT '[]',
    "audienceItems" JSONB NOT NULL DEFAULT '[]',
    "audienceImageUrl" TEXT,
    "audienceImageAlt" JSONB,
    "consultationApproach" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "consultationApproachSecond" JSONB,
    "whyHeading" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "whyItems" JSONB NOT NULL DEFAULT '[]',
    "whyImageUrl" TEXT,
    "whyImageAlt" JSONB,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Service_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HomeService" (
    "id" UUID NOT NULL,
    "doctorId" UUID NOT NULL,
    "title" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "imageUrl" TEXT,
    "imageAlt" JSONB,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HomeService_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpertiseArea" (
    "id" UUID NOT NULL,
    "doctorId" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "title" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "imageUrl" TEXT,
    "imageAlt" JSONB,
    "introduction" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "closingHeading" JSONB,
    "closingText" JSONB,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExpertiseArea_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpertiseSection" (
    "id" UUID NOT NULL,
    "expertiseId" UUID NOT NULL,
    "kind" "ExpertiseSectionKind" NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "heading" JSONB,
    "body" JSONB,
    "items" JSONB,
    "imageUrl" TEXT,
    "imageAlt" JSONB,

    CONSTRAINT "ExpertiseSection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeePlan" (
    "id" UUID NOT NULL,
    "doctorId" UUID NOT NULL,
    "name" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "type" "ConsultationType" NOT NULL,
    "priceText" TEXT NOT NULL,
    "perLabel" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "shortDescription" JSONB,
    "duration" JSONB,
    "highlighted" BOOLEAN NOT NULL DEFAULT false,
    "showOnWebsite" BOOLEAN NOT NULL DEFAULT true,
    "listHeading" JSONB,
    "includedItems" JSONB NOT NULL DEFAULT '[]',
    "buttonText" JSONB NOT NULL DEFAULT '{"en":"Book Appointment","bn":"অ্যাপয়েন্টমেন্ট বুক করুন"}',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeePlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Chamber" (
    "id" UUID NOT NULL,
    "doctorId" UUID NOT NULL,
    "name" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "address" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "offlineFeeText" TEXT NOT NULL,
    "openDays" "DayOfWeek"[] DEFAULT ARRAY[]::"DayOfWeek"[],
    "opensAt" TEXT NOT NULL,
    "closesAt" TEXT NOT NULL,
    "imageUrl" TEXT,
    "imageAlt" JSONB,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Chamber_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Review" (
    "id" UUID NOT NULL,
    "doctorId" UUID NOT NULL,
    "body" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "patientName" TEXT NOT NULL,
    "label" JSONB,
    "rating" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Review_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Faq" (
    "id" UUID NOT NULL,
    "doctorId" UUID NOT NULL,
    "question" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "answer" JSONB NOT NULL DEFAULT '{"en":"","bn":""}',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Faq_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Patient_userId_key" ON "Patient"("userId");

-- CreateIndex
CREATE INDEX "Patient_doctorId_fullName_idx" ON "Patient"("doctorId", "fullName");

-- CreateIndex
CREATE UNIQUE INDEX "Patient_doctorId_phone_key" ON "Patient"("doctorId", "phone");

-- CreateIndex
CREATE UNIQUE INDEX "Patient_doctorId_email_key" ON "Patient"("doctorId", "email");

-- CreateIndex
CREATE INDEX "Appointment_doctorId_status_idx" ON "Appointment"("doctorId", "status");

-- CreateIndex
CREATE INDEX "Appointment_doctorId_appointmentDate_idx" ON "Appointment"("doctorId", "appointmentDate");

-- CreateIndex
CREATE INDEX "Appointment_patientId_idx" ON "Appointment"("patientId");

-- CreateIndex
CREATE INDEX "PatientDocument_patientId_createdAt_idx" ON "PatientDocument"("patientId", "createdAt");

-- CreateIndex
CREATE INDEX "PatientDocument_patientId_type_idx" ON "PatientDocument"("patientId", "type");

-- CreateIndex
CREATE INDEX "Notification_patientId_readAt_idx" ON "Notification"("patientId", "readAt");

-- CreateIndex
CREATE INDEX "Notification_patientId_createdAt_idx" ON "Notification"("patientId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Conversation_patientId_key" ON "Conversation"("patientId");

-- CreateIndex
CREATE INDEX "Conversation_doctorId_idx" ON "Conversation"("doctorId");

-- CreateIndex
CREATE INDEX "Message_conversationId_createdAt_idx" ON "Message"("conversationId", "createdAt");

-- CreateIndex
CREATE INDEX "IncomeEntry_doctorId_occurredOn_idx" ON "IncomeEntry"("doctorId", "occurredOn");

-- CreateIndex
CREATE INDEX "IncomeEntry_doctorId_channel_idx" ON "IncomeEntry"("doctorId", "channel");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

-- CreateIndex
CREATE INDEX "User_role_idx" ON "User"("role");

-- CreateIndex
CREATE INDEX "CompounderProfile_doctorId_idx" ON "CompounderProfile"("doctorId");

-- CreateIndex
CREATE UNIQUE INDEX "CompounderPermission_compounderId_area_key" ON "CompounderPermission"("compounderId", "area");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE INDEX "PhoneOtp_phone_createdAt_idx" ON "PhoneOtp"("phone", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ClinicSettings_doctorId_key" ON "ClinicSettings"("doctorId");

-- CreateIndex
CREATE INDEX "ClinicAddress_settingsId_sortOrder_idx" ON "ClinicAddress"("settingsId", "sortOrder");

-- CreateIndex
CREATE INDEX "OpeningHourRow_settingsId_sortOrder_idx" ON "OpeningHourRow"("settingsId", "sortOrder");

-- CreateIndex
CREATE INDEX "AppointmentTimingRow_settingsId_sortOrder_idx" ON "AppointmentTimingRow"("settingsId", "sortOrder");

-- CreateIndex
CREATE INDEX "SocialLink_settingsId_placement_sortOrder_idx" ON "SocialLink"("settingsId", "placement", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "AboutPage_doctorId_key" ON "AboutPage"("doctorId");

-- CreateIndex
CREATE INDEX "AboutWhyCard_aboutPageId_sortOrder_idx" ON "AboutWhyCard"("aboutPageId", "sortOrder");

-- CreateIndex
CREATE INDEX "BlogPost_doctorId_publishedOn_idx" ON "BlogPost"("doctorId", "publishedOn");

-- CreateIndex
CREATE UNIQUE INDEX "BlogPost_doctorId_slug_key" ON "BlogPost"("doctorId", "slug");

-- CreateIndex
CREATE INDEX "BlogSection_postId_sortOrder_idx" ON "BlogSection"("postId", "sortOrder");

-- CreateIndex
CREATE INDEX "HealthVideo_doctorId_sortOrder_idx" ON "HealthVideo"("doctorId", "sortOrder");

-- CreateIndex
CREATE INDEX "CaseStudy_doctorId_sortOrder_idx" ON "CaseStudy"("doctorId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "CaseStudy_doctorId_slug_key" ON "CaseStudy"("doctorId", "slug");

-- CreateIndex
CREATE INDEX "CaseStudySection_caseStudyId_placement_sortOrder_idx" ON "CaseStudySection"("caseStudyId", "placement", "sortOrder");

-- CreateIndex
CREATE INDEX "Service_doctorId_sortOrder_idx" ON "Service"("doctorId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "Service_doctorId_slug_key" ON "Service"("doctorId", "slug");

-- CreateIndex
CREATE INDEX "HomeService_doctorId_sortOrder_idx" ON "HomeService"("doctorId", "sortOrder");

-- CreateIndex
CREATE INDEX "ExpertiseArea_doctorId_sortOrder_idx" ON "ExpertiseArea"("doctorId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "ExpertiseArea_doctorId_slug_key" ON "ExpertiseArea"("doctorId", "slug");

-- CreateIndex
CREATE INDEX "ExpertiseSection_expertiseId_sortOrder_idx" ON "ExpertiseSection"("expertiseId", "sortOrder");

-- CreateIndex
CREATE INDEX "FeePlan_doctorId_type_idx" ON "FeePlan"("doctorId", "type");

-- CreateIndex
CREATE INDEX "FeePlan_doctorId_sortOrder_idx" ON "FeePlan"("doctorId", "sortOrder");

-- CreateIndex
CREATE INDEX "Chamber_doctorId_sortOrder_idx" ON "Chamber"("doctorId", "sortOrder");

-- CreateIndex
CREATE INDEX "Review_doctorId_sortOrder_idx" ON "Review"("doctorId", "sortOrder");

-- CreateIndex
CREATE INDEX "Faq_doctorId_sortOrder_idx" ON "Faq"("doctorId", "sortOrder");

-- AddForeignKey
ALTER TABLE "Patient" ADD CONSTRAINT "Patient_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Patient" ADD CONSTRAINT "Patient_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_homeServiceId_fkey" FOREIGN KEY ("homeServiceId") REFERENCES "HomeService"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_chamberId_fkey" FOREIGN KEY ("chamberId") REFERENCES "Chamber"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PatientDocument" ADD CONSTRAINT "PatientDocument_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PatientDocument" ADD CONSTRAINT "PatientDocument_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "PatientDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IncomeEntry" ADD CONSTRAINT "IncomeEntry_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IncomeEntry" ADD CONSTRAINT "IncomeEntry_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IncomeEntry" ADD CONSTRAINT "IncomeEntry_chamberId_fkey" FOREIGN KEY ("chamberId") REFERENCES "Chamber"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DoctorProfile" ADD CONSTRAINT "DoctorProfile_id_fkey" FOREIGN KEY ("id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompounderProfile" ADD CONSTRAINT "CompounderProfile_id_fkey" FOREIGN KEY ("id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompounderProfile" ADD CONSTRAINT "CompounderProfile_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompounderPermission" ADD CONSTRAINT "CompounderPermission_compounderId_fkey" FOREIGN KEY ("compounderId") REFERENCES "CompounderProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicSettings" ADD CONSTRAINT "ClinicSettings_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicAddress" ADD CONSTRAINT "ClinicAddress_settingsId_fkey" FOREIGN KEY ("settingsId") REFERENCES "ClinicSettings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OpeningHourRow" ADD CONSTRAINT "OpeningHourRow_settingsId_fkey" FOREIGN KEY ("settingsId") REFERENCES "ClinicSettings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppointmentTimingRow" ADD CONSTRAINT "AppointmentTimingRow_settingsId_fkey" FOREIGN KEY ("settingsId") REFERENCES "ClinicSettings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialLink" ADD CONSTRAINT "SocialLink_settingsId_fkey" FOREIGN KEY ("settingsId") REFERENCES "ClinicSettings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AboutPage" ADD CONSTRAINT "AboutPage_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AboutWhyCard" ADD CONSTRAINT "AboutWhyCard_aboutPageId_fkey" FOREIGN KEY ("aboutPageId") REFERENCES "AboutPage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BlogPost" ADD CONSTRAINT "BlogPost_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BlogSection" ADD CONSTRAINT "BlogSection_postId_fkey" FOREIGN KEY ("postId") REFERENCES "BlogPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthVideo" ADD CONSTRAINT "HealthVideo_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseStudy" ADD CONSTRAINT "CaseStudy_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseStudySection" ADD CONSTRAINT "CaseStudySection_caseStudyId_fkey" FOREIGN KEY ("caseStudyId") REFERENCES "CaseStudy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Service" ADD CONSTRAINT "Service_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HomeService" ADD CONSTRAINT "HomeService_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpertiseArea" ADD CONSTRAINT "ExpertiseArea_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpertiseSection" ADD CONSTRAINT "ExpertiseSection_expertiseId_fkey" FOREIGN KEY ("expertiseId") REFERENCES "ExpertiseArea"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeePlan" ADD CONSTRAINT "FeePlan_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Chamber" ADD CONSTRAINT "Chamber_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Faq" ADD CONSTRAINT "Faq_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
