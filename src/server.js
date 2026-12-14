const { createApp } = require("./app");
const { env } = require("./config/env");
const { prisma } = require("./shared/lib/prisma");
const { attach } = require("./shared/realtime");

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`API listening on port ${env.PORT}`);
});

attach(server);

async function shutdown() {
  server.close();
  await prisma.$disconnect();
}

process.on("SIGINT", () => {
  void shutdown();
});

process.on("SIGTERM", () => {
  void shutdown();
});
