import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import swaggerUi from "swagger-ui-express";
import { openApiSpec } from "./docs/openapi.js";
import { errorHandler, notFoundHandler, requestIdMiddleware } from "./lib/errors.js";
import { logger } from "./lib/logger.js";
import { adminRouter } from "./modules/admin/admin.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { beneficiariesRouter } from "./modules/beneficiaries/beneficiaries.routes.js";
import { kycRouter } from "./modules/kyc/kyc.routes.js";
import { notificationsRouter } from "./modules/notifications/notifications.routes.js";
import { salaryAccountRouter } from "./modules/salary-account/salary-account.routes.js";
import { paymentWebhooksRouter, splitsRouter } from "./modules/splits/splits.routes.js";
import { transactionsRouter } from "./modules/transactions/transactions.routes.js";
import { walletsRouter } from "./modules/wallets/wallets.routes.js";
import { contactRouter } from "./routes/contact.routes.js";
import { healthRouter } from "./routes/health.routes.js";

export function createApp() {
  const app = express();

  app.set("trust proxy", 1);

  app.use(requestIdMiddleware);
  app.use(helmet());
  const corsOrigin = (process.env.APP_URL ?? "http://localhost:5173").replace(/\/+$/, "");
  app.use(
    cors({
      origin: corsOrigin,
      credentials: true,
    })
  );

  app.use(
    rateLimit({
      windowMs: 60 * 1000,
      max: 120,
      standardHeaders: true,
      legacyHeaders: false,
    })
  );

  if (process.env.NODE_ENV !== "test") {
    app.use(pinoHttp({ logger }));
  }

  // Preserve raw body for webhook HMAC signature verification
  app.use(
    express.json({
      limit: "5mb",
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );
  app.use(cookieParser());

  // OpenAPI documentation
  app.get("/api/docs-json", (_req, res) => {
    res.json(openApiSpec);
  });
  app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openApiSpec));

  // API v1 routes
  app.use("/api/v1/health", healthRouter);
  app.use("/api/v1/contact", contactRouter);
  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/kyc", kycRouter);
  app.use("/api/v1/salary-account", salaryAccountRouter);
  app.use("/api/v1/wallets", walletsRouter);
  app.use("/api/v1/beneficiaries", beneficiariesRouter);
  app.use("/api/v1/splits", splitsRouter);
  app.use("/api/v1/payments/webhooks", paymentWebhooksRouter);
  app.use("/api/v1/transactions", transactionsRouter);
  app.use("/api/v1/notifications", notificationsRouter);
  app.use("/api/v1/admin", adminRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
