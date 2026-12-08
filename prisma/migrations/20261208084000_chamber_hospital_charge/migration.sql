CREATE TYPE "HospitalChargeType" AS ENUM ('NONE', 'FIXED', 'PERCENT');

ALTER TABLE "Chamber" ADD COLUMN "hospitalCharge" "HospitalChargeType" NOT NULL DEFAULT 'NONE';
ALTER TABLE "Chamber" ADD COLUMN "hospitalChargeAmount" DECIMAL(12,2) NOT NULL DEFAULT 0;
