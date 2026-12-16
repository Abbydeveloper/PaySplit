import { createApp } from "./app.js";
import { getEnv } from "./config/env.js";
import { logger } from "./lib/logger.js";
import { prisma } from "./lib/prisma.js";
import { startSplitScheduler } from "./modules/splits/split-scheduler.js";

const env = getEnv();
const app = createApp();

let schedulerHandle: NodeJS.Timeout | null = null;

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, "PaySplit API listening");
  if (env.SCHEDULER_ENABLED && env.NODE_ENV !== "test") {
    schedulerHandle = startSplitScheduler();
  }
});

async function shutdown(signal: string) {
  logger.info({ signal }, "Shutting down PaySplit API");
  if (schedulerHandle) clearInterval(schedulerHandle);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
