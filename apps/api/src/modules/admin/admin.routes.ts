import { Router } from "express";
import {
  type AuthenticatedRequest,
  requireAdmin,
  requireAuth,
} from "../../middleware/auth.middleware.js";
import {
  adminKycOverrideSchema,
  adminRetryFailedPayout,
  adminTestPayinSchema,
  getAdminOverview,
  getAdminUserDetail,
  initiateAdminTestPayin,
  listAdminFailedPayouts,
  listAdminTransactions,
  listAdminUsers,
  overrideUserKycStatus,
} from "./admin.service.js";

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);

adminRouter.get("/overview", async (_req, res, next) => {
  try {
    const overview = await getAdminOverview();
    res.json({ overview });
  } catch (err) {
    next(err);
  }
});

adminRouter.get("/users", async (_req, res, next) => {
  try {
    const users = await listAdminUsers();
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

adminRouter.get("/transactions", async (_req, res, next) => {
  try {
    const transactions = await listAdminTransactions();
    res.json({ transactions });
  } catch (err) {
    next(err);
  }
});

adminRouter.post("/test-payin", async (req: AuthenticatedRequest, res, next) => {
  try {
    const input = adminTestPayinSchema.parse(req.body);
    const result = await initiateAdminTestPayin(req.user!.id, input, {
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

adminRouter.get("/users/:id", async (req, res, next) => {
  try {
    const user = await getAdminUserDetail(String(req.params.id));
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

adminRouter.get("/failed-payouts", async (_req, res, next) => {
  try {
    const failedPayouts = await listAdminFailedPayouts();
    res.json({ failedPayouts });
  } catch (err) {
    next(err);
  }
});

adminRouter.post("/failed-payouts/:id/retry", async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await adminRetryFailedPayout(req.user!.id, String(req.params.id), {
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });
    res.json({ item: result });
  } catch (err) {
    next(err);
  }
});

adminRouter.post("/users/:id/kyc-override", async (req: AuthenticatedRequest, res, next) => {
  try {
    const input = adminKycOverrideSchema.parse(req.body);
    const user = await overrideUserKycStatus(req.user!.id, String(req.params.id), input, {
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });
    res.json({ user });
  } catch (err) {
    next(err);
  }
});
