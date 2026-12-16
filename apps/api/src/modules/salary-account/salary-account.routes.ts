import { Router } from "express";
import {
  type AuthenticatedRequest,
  requireAuth,
  requireEmailVerified,
  requireKycApproved,
} from "../../middleware/auth.middleware.js";
import { getSalaryAccountForUser, provisionSalaryAccount } from "./salary-account.service.js";

export const salaryAccountRouter = Router();

salaryAccountRouter.get("/", requireAuth, requireEmailVerified, async (req: AuthenticatedRequest, res, next) => {
  try {
    const account = await getSalaryAccountForUser(req.user!.id);
    res.json({ salaryAccount: account });
  } catch (err) {
    next(err);
  }
});

salaryAccountRouter.post(
  "/provision",
  requireAuth,
  requireEmailVerified,
  requireKycApproved,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const account = await provisionSalaryAccount(req.user!.id, {
        ipAddress: req.ip,
        userAgent: req.get("user-agent"),
      });
      res.status(201).json({ salaryAccount: account });
    } catch (err) {
      next(err);
    }
  }
);
