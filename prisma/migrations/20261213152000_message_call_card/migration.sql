CREATE TYPE "CallMode" AS ENUM ('AUDIO', 'VIDEO');

ALTER TABLE "Message" ADD COLUMN "callMode" "CallMode";
ALTER TABLE "Message" ADD COLUMN "callDurationSec" INTEGER;
