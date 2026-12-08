const path = require("path");
const cors = require("cors");
const express = require("express");
const helmet = require("helmet");
const { env } = require("./config/env");
const { apiRouter } = require("./routes");
const { errorHandler } = require("./shared/middleware/error-handler");
const { localeMiddleware } = require("./shared/middleware/locale");
const { notFoundHandler } = require("./shared/middleware/not-found");
const { prisma } = require("./shared/lib/prisma");

function createApp() {
  const app = express();
  app.set("trust proxy", 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );
  app.use(
    cors({
      origin: env.CORS_ORIGIN,
      credentials: true,
      methods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "Accept-Language"],
      exposedHeaders: ["Content-Disposition"],
    }),
  );
  app.use(localeMiddleware);
  app.use(express.json({ limit: "2mb" }));
  app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

  app.get("/", (req, res) => {
    res.json({
      message: "Doctor api is running",
      status: "ok",
    });
  });
  
  app.use("/api", apiRouter);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
