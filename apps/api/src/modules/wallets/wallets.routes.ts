import { Router } from "express";
import {
  type AuthenticatedRequest,
  requireAuth,
  requireEmailVerified,
  requireKycApproved,
} from "../../middleware/auth.middleware.js";
import {
  archiveWallet,
  createWallet,
  createWalletSchema,
  listWalletsForUser,
  moveToSalarySchema,
  moveWalletFundsToSalary,
  updateWallet,
  updateWalletSchema,
} from "./wallets.service.js";

export const walletsRouter = Router();

walletsRouter.use(requireAuth, requireEmailVerified);

walletsRouter.get("/", async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await listWalletsForUser(req.user!.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

walletsRouter.post("/", async (req: AuthenticatedRequest, res, next) => {
  try {
    const input = createWalletSchema.parse(req.body);
    const wallet = await createWallet(req.user!.id, input, {
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });
    res.status(201).json({ wallet });
  } catch (err) {
    next(err);
  }
});

walletsRouter.patch("/:id", async (req: AuthenticatedRequest, res, next) => {
  try {
    const input = updateWalletSchema.parse(req.body);
    const wallet = await updateWallet(req.user!.id, String(req.params.id), input, {
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });
    res.json({ wallet });
  } catch (err) {
    next(err);
  }
});

walletsRouter.delete("/:id", async (req: AuthenticatedRequest, res, next) => {
  try {
    await archiveWallet(req.user!.id, String(req.params.id), {
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

walletsRouter.post("/:id/move-to-salary", requireKycApproved, async (req: AuthenticatedRequest, res, next) => {
  try {
    const input = moveToSalarySchema.parse(req.body);
    const result = await moveWalletFundsToSalary(
      req.user!.id,
      String(req.params.id),
      input,
      {
        ipAddress: req.ip,
        userAgent: req.get("user-agent"),
      }
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});
