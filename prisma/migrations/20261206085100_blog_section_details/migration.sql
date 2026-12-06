CREATE TYPE "BlogImageSide" AS ENUM ('LEFT', 'RIGHT');

ALTER TABLE "BlogSection" ADD COLUMN "closingText" JSONB;
ALTER TABLE "BlogSection" ADD COLUMN "imageSide" "BlogImageSide";
