ALTER TABLE "CompounderProfile" ADD COLUMN "chamberId" UUID;

CREATE INDEX "CompounderProfile_chamberId_idx" ON "CompounderProfile"("chamberId");

ALTER TABLE "CompounderProfile" ADD CONSTRAINT "CompounderProfile_chamberId_fkey" FOREIGN KEY ("chamberId") REFERENCES "Chamber"("id") ON DELETE SET NULL ON UPDATE CASCADE;
