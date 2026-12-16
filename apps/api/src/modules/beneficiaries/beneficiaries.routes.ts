import { Router } from "express";
import {
  type AuthenticatedRequest,
  requireAuth,
  requireEmailVerified,
} from "../../middleware/auth.middleware.js";
import {
  archiveBeneficiary,
  createBeneficiary,
  createBeneficiarySchema,
  listBeneficiariesForUser,
  listSupportedBanks,
  resolveBankAccountSchema,
  resolveRecipientBankAccount,
  updateBeneficiary,
  updateBeneficiarySchema,
} from "./beneficiaries.service.js";

export const beneficiariesRouter = Router();

beneficiariesRouter.use(requireAuth, requireEmailVerified);

beneficiariesRouter.get("/banks", async (req, res, next) => {
  try {
    const country = typeof req.query.country === "string" ? req.query.country : "NG";
    const banks = await listSupportedBanks(country);
    res.json({ banks });
  } catch (err) {
    next(err);
  }
});

beneficiariesRouter.post("/resolve", async (req, res, next) => {
  try {
    const input = resolveBankAccountSchema.parse(req.body);
    const resolved = await resolveRecipientBankAccount(input);
    res.json({ account: resolved });
  } catch (err) {
    next(err);
  }
});

beneficiariesRouter.get("/", async (req: AuthenticatedRequest, res, next) => {
  try {
    const beneficiaries = await listBeneficiariesForUser(req.user!.id);
    res.json({ beneficiaries });
  } catch (err) {
    next(err);
  }
});

beneficiariesRouter.post("/", async (req: AuthenticatedRequest, res, next) => {
  try {
    const input = createBeneficiarySchema.parse(req.body);
    const beneficiary = await createBeneficiary(req.user!.id, input, {
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });
    res.status(201).json({ beneficiary });
  } catch (err) {
    next(err);
  }
});

beneficiariesRouter.patch("/:id", async (req: AuthenticatedRequest, res, next) => {
  try {
    const input = updateBeneficiarySchema.parse(req.body);
    const beneficiary = await updateBeneficiary(
      req.user!.id,
      String(req.params.id),
      input,
      {
        ipAddress: req.ip,
        userAgent: req.get("user-agent"),
      }
    );
    res.json({ beneficiary });
  } catch (err) {
    next(err);
  }
});

beneficiariesRouter.delete("/:id", async (req: AuthenticatedRequest, res, next) => {
  try {
    await archiveBeneficiary(req.user!.id, String(req.params.id), {
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});
