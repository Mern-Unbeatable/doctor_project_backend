CREATE TYPE "ClinicNoticeKind" AS ENUM ('DOCUMENT', 'MESSAGE');

CREATE TABLE "ClinicNotice" (
    "id" UUID NOT NULL,
    "doctorId" UUID NOT NULL,
    "kind" "ClinicNoticeKind" NOT NULL,
    "patientId" UUID,
    "phone" TEXT NOT NULL DEFAULT '',
    "title" TEXT NOT NULL,
    "documentId" UUID,
    "conversationId" UUID,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClinicNotice_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ClinicNotice_doctorId_createdAt_idx" ON "ClinicNotice"("doctorId", "createdAt");
CREATE INDEX "ClinicNotice_doctorId_readAt_idx" ON "ClinicNotice"("doctorId", "readAt");

ALTER TABLE "ClinicNotice" ADD CONSTRAINT "ClinicNotice_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ClinicNotice" ADD CONSTRAINT "ClinicNotice_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ClinicNotice" ADD CONSTRAINT "ClinicNotice_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "PatientDocument"("id") ON DELETE SET NULL ON UPDATE CASCADE;
