const dotenv = require("dotenv");
const { z } = require("zod");

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1),
  CORS_ORIGIN: z
    .string()
    .optional()
    .transform((value) => {
      const items = value
        ?.split(",")
        .map((item) => item.trim())
        .filter(Boolean);
      return items && items.length > 0 ? items : undefined;
    }),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
    .join("\n");
  throw new Error(`Invalid environment.\n${details}`);
}

module.exports = { env: parsed.data };
