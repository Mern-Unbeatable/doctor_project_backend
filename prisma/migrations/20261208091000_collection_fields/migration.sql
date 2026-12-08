ALTER TABLE "IncomeEntry" ADD COLUMN "patientName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "IncomeEntry" ADD COLUMN "patientPhone" TEXT;
ALTER TABLE "IncomeEntry" ADD COLUMN "hospitalAmount" DECIMAL(12,2) NOT NULL DEFAULT 0;
ALTER TABLE "IncomeEntry" ADD COLUMN "netAmount" DECIMAL(12,2) NOT NULL DEFAULT 0;

UPDATE "IncomeEntry" SET "netAmount" = "amount";

ALTER TABLE "IncomeEntry" ALTER COLUMN "currency" SET DEFAULT 'BDT';
