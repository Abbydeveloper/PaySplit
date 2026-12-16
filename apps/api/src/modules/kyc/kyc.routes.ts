import { type Request, Router } from "express";
import {
  type AuthenticatedRequest,
  requireAuth,
  requireEmailVerified,
} from "../../middleware/auth.middleware.js";
import { submitIdentitySchema, submitLivenessSchema } from "./kyc.schemas.js";
import {
  getKycStatusForUser,
  processKycWebhook,
  submitIdentityVerification,
  submitLivenessVerification,
} from "./kyc.service.js";

export const kycRouter = Router();

function getRequestMeta(req: Request) {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
  };
}

kycRouter.get("/status", requireAuth, async (req: AuthenticatedRequest, res) => {
  const status = await getKycStatusForUser(req.user!.id);
  res.status(200).json(status);
});

kycRouter.post(
  "/identity",
  requireAuth,
  requireEmailVerified,
  async (req: AuthenticatedRequest, res) => {
    const input = submitIdentitySchema.parse(req.body);
    const result = await submitIdentityVerification(req.user!.id, input, getRequestMeta(req));
    res.status(201).json(result);
  }
);

kycRouter.post(
  "/liveness",
  requireAuth,
  requireEmailVerified,
  async (req: AuthenticatedRequest, res) => {
    const input = submitLivenessSchema.parse(req.body);
    const result = await submitLivenessVerification(req.user!.id, input, getRequestMeta(req));
    res.status(200).json(result);
  }
);

kycRouter.post("/webhooks/:provider", async (req, res) => {
  const provider = String(req.params.provider ?? "");
  const rawBody = (req as Request & { rawBody?: Buffer }).rawBody ?? Buffer.from(JSON.stringify(req.body));
  const signature =
    req.get("x-dojah-signature") ?? req.get("x-webhook-signature") ?? req.get("x-signature");
  const result = await processKycWebhook(provider, rawBody, signature, req.body);
  res.status(200).json(result);
});
