import { Router } from "express";
import { prisma } from "../lib/prisma.js";

export const healthRouter = Router();

healthRouter.get("/", async (_req, res) => {
  let database: "ok" | "unavailable" = "unavailable";

  if (process.env.DATABASE_URL) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      database = "ok";
    } catch {
      database = "unavailable";
    }
  }

  const statusCode = database === "ok" || !process.env.DATABASE_URL ? 200 : 503;

  res.status(statusCode).json({
    status: statusCode === 200 ? "ok" : "degraded",
    service: "paysplit-api",
    database,
    timestamp: new Date().toISOString(),
  });
});
