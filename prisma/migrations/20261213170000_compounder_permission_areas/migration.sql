DELETE FROM "CompounderPermission";

ALTER TABLE "CompounderPermission" ALTER COLUMN "area" TYPE TEXT;

DROP TYPE "PermissionArea";

CREATE TYPE "PermissionArea" AS ENUM (
  'APPOINTMENTS',
  'PATIENTS',
  'COLLECTIONS',
  'DOCUMENTS',
  'MESSAGES',
  'FINANCE',
  'BLOG',
  'ABOUT',
  'WEBSITE',
  'PACKAGES',
  'CONSULTATION_FEES',
  'CHAMBERS',
  'REVIEWS',
  'FAQ'
);

ALTER TABLE "CompounderPermission"
  ALTER COLUMN "area" TYPE "PermissionArea"
  USING "area"::"PermissionArea";

INSERT INTO "CompounderPermission" ("id", "compounderId", "area", "allowed", "updatedAt")
SELECT
  md5(random()::text || clock_timestamp()::text || c."id"::text || v.area)::uuid,
  c."id",
  v.area::"PermissionArea",
  v.allowed,
  CURRENT_TIMESTAMP
FROM "CompounderProfile" c
CROSS JOIN (
  VALUES
    ('APPOINTMENTS', true),
    ('PATIENTS', true),
    ('COLLECTIONS', true),
    ('DOCUMENTS', true),
    ('MESSAGES', false),
    ('FINANCE', false),
    ('BLOG', true),
    ('ABOUT', true),
    ('WEBSITE', true),
    ('PACKAGES', true),
    ('CONSULTATION_FEES', true),
    ('CHAMBERS', true),
    ('REVIEWS', true),
    ('FAQ', true)
) AS v(area, allowed);
