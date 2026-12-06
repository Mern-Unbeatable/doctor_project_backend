ALTER TABLE "AboutPage" ADD COLUMN "onlineCardTitle" JSONB NOT NULL DEFAULT '{"en":"","bn":""}';
ALTER TABLE "AboutPage" ADD COLUMN "onlineCardLine" JSONB;
