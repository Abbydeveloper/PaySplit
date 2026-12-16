import crypto from "node:crypto";
import { Router, type Request } from "express";
import {
  type AuthenticatedRequest,
  requireAuth,
  requireEmailVerified,
  requireKycApproved,
} from "../../middleware/auth.middleware.js";
import {
  createSplitRule,
  createSplitRuleSchema,
  deleteSplitRule,
  executeSplitForUser,
  listSplitExecutionsForUser,
  listSplitRulesForUser,
  previewSplitForUser,
  previewSplitSchema,
  processPaymentWebhook,
  retryFailedSplitItem,
  runManualSplitSchema,
  updateSplitRule,
  updateSplitRuleSchema,
} from "./splits.service.js";

export const splitsRouter = Router();

splitsRouter.get("/rules", requireAuth, requireEmailVerified, async (req: AuthenticatedRequest, res, next) => {
  try {
    const rules = await listSplitRulesForUser(req.user!.id);
    res.json({ rules });
  } catch (err) {
    next(err);
  }
});

splitsRouter.post("/rules", requireAuth, requireEmailVerified, async (req: AuthenticatedRequest, res, next) => {
  try {
    const input = createSplitRuleSchema.parse(req.body);
    const rule = await createSplitRule(req.user!.id, input, {
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });
    res.status(201).json({ rule });
  } catch (err) {
    next(err);
  }
});

splitsRouter.patch("/rules/:id", requireAuth, requireEmailVerified, async (req: AuthenticatedRequest, res, next) => {
  try {
    const input = updateSplitRuleSchema.parse(req.body);
    const rule = await updateSplitRule(req.user!.id, String(req.params.id), input, {
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });
    res.json({ rule });
  } catch (err) {
    next(err);
  }
});

splitsRouter.delete("/rules/:id", requireAuth, requireEmailVerified, async (req: AuthenticatedRequest, res, next) => {
  try {
    await deleteSplitRule(req.user!.id, String(req.params.id), {
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

splitsRouter.post("/preview", requireAuth, requireEmailVerified, async (req: AuthenticatedRequest, res, next) => {
  try {
    const input = previewSplitSchema.parse(req.body);
    const plan = await previewSplitForUser(req.user!.id, input.salaryAmountMinor);
    res.json({ plan });
  } catch (err) {
    next(err);
  }
});

splitsRouter.post(
  "/run",
  requireAuth,
  requireEmailVerified,
  requireKycApproved,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const input = runManualSplitSchema.parse(req.body ?? {});
      const idempotencyKey =
        input.idempotencyKey ?? `MANUAL:${req.user!.id}:${Date.now()}:${crypto.randomBytes(3).toString("hex")}`;
      const execution = await executeSplitForUser(req.user!.id, {
        triggerType: "MANUAL",
        idempotencyKey,
        salaryAmountMinor: input.amountMinor ? BigInt(input.amountMinor) : undefined,
        meta: {
          ipAddress: req.ip,
          userAgent: req.get("user-agent"),
        },
      });
      res.status(201).json({ execution });
    } catch (err) {
      next(err);
    }
  }
);

splitsRouter.get("/executions", requireAuth, requireEmailVerified, async (req: AuthenticatedRequest, res, next) => {
  try {
    const executions = await listSplitExecutionsForUser(req.user!.id);
    res.json({ executions });
  } catch (err) {
    next(err);
  }
});

splitsRouter.post(
  "/items/:id/retry",
  requireAuth,
  requireEmailVerified,
  requireKycApproved,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const item = await retryFailedSplitItem(req.user!.id, String(req.params.id), {
        ipAddress: req.ip,
        userAgent: req.get("user-agent"),
      });
      res.json({ item });
    } catch (err) {
      next(err);
    }
  }
);

export const paymentWebhooksRouter = Router();

paymentWebhooksRouter.post("/:provider", async (req: Request, res, next) => {
  try {
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}));
    const sig =
      req.get("monnify-signature") ??
      req.get("x-webhook-signature") ??
      req.get("x-signature");
    const result = await processPaymentWebhook(String(req.params.provider), rawBody, sig, req.body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});
