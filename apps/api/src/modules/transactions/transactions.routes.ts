import { Router } from "express";
import {
  type AuthenticatedRequest,
  requireAuth,
  requireEmailVerified,
} from "../../middleware/auth.middleware.js";
import {
  generateReceiptPdf,
  generateStatementCsv,
  generateStatementPdf,
  getTransactionDetailForUser,
  listTransactionsForUser,
  listTransactionsQuerySchema,
} from "./transactions.service.js";

export const transactionsRouter = Router();

transactionsRouter.use(requireAuth, requireEmailVerified);

transactionsRouter.get("/", async (req: AuthenticatedRequest, res, next) => {
  try {
    const query = listTransactionsQuerySchema.parse(req.query);
    const result = await listTransactionsForUser(req.user!.id, query);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

transactionsRouter.get("/statement.csv", async (req: AuthenticatedRequest, res, next) => {
  try {
    const query = listTransactionsQuerySchema.parse(req.query);
    const csv = await generateStatementCsv(req.user!.id, query);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="paysplit-statement.csv"');
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

transactionsRouter.get("/statement.pdf", async (req: AuthenticatedRequest, res, next) => {
  try {
    const query = listTransactionsQuerySchema.parse(req.query);
    const pdf = await generateStatementPdf(req.user!.id, query);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", 'attachment; filename="paysplit-statement.pdf"');
    res.send(pdf);
  } catch (err) {
    next(err);
  }
});

transactionsRouter.get("/:id", async (req: AuthenticatedRequest, res, next) => {
  try {
    const transaction = await getTransactionDetailForUser(req.user!.id, String(req.params.id));
    res.json({ transaction });
  } catch (err) {
    next(err);
  }
});

transactionsRouter.get("/:id/receipt.pdf", async (req: AuthenticatedRequest, res, next) => {
  try {
    const pdf = await generateReceiptPdf(req.user!.id, String(req.params.id));
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="paysplit-receipt-${String(req.params.id)}.pdf"`
    );
    res.send(pdf);
  } catch (err) {
    next(err);
  }
});
