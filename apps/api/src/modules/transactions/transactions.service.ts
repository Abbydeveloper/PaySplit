import { TRANSACTION_STATUSES, TRANSACTION_TYPES, formatMinorUnits } from "@paysplit/shared";
import type { Prisma } from "@prisma/client";
import PDFDocument from "pdfkit";
import { z } from "zod";
import { AppError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";

export const listTransactionsQuerySchema = z.object({
  type: z.enum(TRANSACTION_TYPES).optional(),
  status: z.enum(TRANSACTION_STATUSES).optional(),
  search: z.string().trim().max(100).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).default(0),
});

function buildWhere(
  userId: string,
  filters: z.infer<typeof listTransactionsQuerySchema>
): Prisma.LedgerTransactionWhereInput {
  const where: Prisma.LedgerTransactionWhereInput = { userId };
  if (filters.type) where.type = filters.type;
  if (filters.status) where.status = filters.status;
  if (filters.from || filters.to) {
    where.createdAt = {
      ...(filters.from ? { gte: new Date(filters.from) } : {}),
      ...(filters.to ? { lte: new Date(filters.to) } : {}),
    };
  }
  if (filters.search) {
    where.OR = [
      { reference: { contains: filters.search, mode: "insensitive" } },
      { description: { contains: filters.search, mode: "insensitive" } },
      { sourceLabel: { contains: filters.search, mode: "insensitive" } },
      { destinationLabel: { contains: filters.search, mode: "insensitive" } },
    ];
  }
  return where;
}

export async function listTransactionsForUser(
  userId: string,
  filters: z.infer<typeof listTransactionsQuerySchema>
) {
  const where = buildWhere(userId, filters);
  const [total, rows] = await Promise.all([
    prisma.ledgerTransaction.count({ where }),
    prisma.ledgerTransaction.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: filters.limit,
      skip: filters.offset,
    }),
  ]);

  return {
    total,
    limit: filters.limit,
    offset: filters.offset,
    transactions: rows.map((t) => ({
      id: t.id,
      reference: t.reference,
      type: t.type,
      status: t.status,
      currency: t.currency,
      amountMinor: Number(t.amountMinor),
      feeMinor: Number(t.feeMinor),
      description: t.description,
      sourceLabel: t.sourceLabel,
      destinationLabel: t.destinationLabel,
      providerReference: t.providerReference,
      failureReason: t.failureReason,
      createdAt: t.createdAt,
    })),
  };
}

export async function getTransactionDetailForUser(userId: string, transactionId: string) {
  const txn = await prisma.ledgerTransaction.findFirst({
    where: { id: transactionId, userId },
    include: {
      entries: {
        include: {
          ledgerAccount: { select: { code: true, name: true, type: true } },
        },
      },
    },
  });

  if (!txn) {
    throw new AppError(404, "TRANSACTION_NOT_FOUND", "Transaction not found.");
  }

  return {
    id: txn.id,
    reference: txn.reference,
    type: txn.type,
    status: txn.status,
    currency: txn.currency,
    amountMinor: Number(txn.amountMinor),
    feeMinor: Number(txn.feeMinor),
    description: txn.description,
    sourceLabel: txn.sourceLabel,
    destinationLabel: txn.destinationLabel,
    providerReference: txn.providerReference,
    failureReason: txn.failureReason,
    createdAt: txn.createdAt,
    entries: txn.entries.map((e) => ({
      id: e.id,
      direction: e.direction,
      amountMinor: Number(e.amountMinor),
      accountCode: e.ledgerAccount.code,
      accountName: e.ledgerAccount.name,
      accountType: e.ledgerAccount.type,
    })),
  };
}

function csvEscape(val: string | number | null | undefined): string {
  const s = String(val ?? "");
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function generateStatementCsv(
  userId: string,
  filters: z.infer<typeof listTransactionsQuerySchema>
): Promise<string> {
  const where = buildWhere(userId, filters);
  const rows = await prisma.ledgerTransaction.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 1000,
  });

  const header = [
    "Date (UTC)",
    "Reference",
    "Type",
    "Status",
    "Source",
    "Destination",
    "Amount (NGN)",
    "Fee (NGN)",
    "Description",
  ].join(",");

  const lines = rows.map((t) =>
    [
      t.createdAt.toISOString(),
      t.reference,
      t.type,
      t.status,
      t.sourceLabel,
      t.destinationLabel,
      (Number(t.amountMinor) / 100).toFixed(2),
      (Number(t.feeMinor) / 100).toFixed(2),
      t.description,
    ]
      .map(csvEscape)
      .join(",")
  );

  return [header, ...lines].join("\n");
}

function renderPdfBuffer(build: (doc: PDFKit.PDFDocument) => void): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48, size: "A4" });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    build(doc);
    doc.end();
  });
}

export async function generateReceiptPdf(userId: string, transactionId: string): Promise<Buffer> {
  const [txn, user] = await Promise.all([
    getTransactionDetailForUser(userId, transactionId),
    prisma.user.findUnique({
      where: { id: userId },
      select: { firstName: true, lastName: true, email: true },
    }),
  ]);

  return renderPdfBuffer((doc) => {
    doc.fillColor("#071B34").fontSize(20).text("PaySplit Transaction Receipt");
    doc.moveDown(0.5);
    doc
      .fillColor("#475569")
      .fontSize(10)
      .text(`Generated: ${new Date().toISOString()}`)
      .text(`Account Holder: ${user?.firstName ?? ""} ${user?.lastName ?? ""} (${user?.email ?? ""})`);

    doc.moveDown(1);
    doc.fillColor("#0F172A").fontSize(14).text(formatMinorUnits(txn.amountMinor));
    doc.fontSize(10).fillColor("#334155").text(`Status: ${txn.status}  |  Type: ${txn.type}`);

    doc.moveDown(1);
    const rows: Array<[string, string]> = [
      ["Reference", txn.reference],
      ["Date", new Date(txn.createdAt).toUTCString()],
      ["From", txn.sourceLabel],
      ["To", txn.destinationLabel],
      ["Fee", formatMinorUnits(txn.feeMinor)],
      ["Description", txn.description],
    ];
    if (txn.providerReference) rows.push(["Provider Ref", txn.providerReference]);

    for (const [label, value] of rows) {
      doc.font("Helvetica-Bold").text(`${label}: `, { continued: true });
      doc.font("Helvetica").text(value);
    }

    doc.moveDown(1.5);
    doc.font("Helvetica-Bold").fontSize(11).text("Double-Entry Ledger Breakdown");
    doc.moveDown(0.3);
    doc.font("Helvetica").fontSize(9);
    for (const entry of txn.entries) {
      doc.text(
        `${entry.direction.padEnd(7)} ${formatMinorUnits(entry.amountMinor).padEnd(18)} ${entry.accountName} (${entry.accountCode})`
      );
    }
  });
}

export async function generateStatementPdf(
  userId: string,
  filters: z.infer<typeof listTransactionsQuerySchema>
): Promise<Buffer> {
  const where = buildWhere(userId, filters);
  const [user, rows] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { firstName: true, lastName: true, email: true },
    }),
    prisma.ledgerTransaction.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 250,
    }),
  ]);

  return renderPdfBuffer((doc) => {
    doc.fillColor("#071B34").fontSize(20).text("PaySplit Account Statement");
    doc.moveDown(0.4);
    doc
      .fillColor("#475569")
      .fontSize(10)
      .text(`Account Holder: ${user?.firstName ?? ""} ${user?.lastName ?? ""} (${user?.email ?? ""})`)
      .text(`Generated: ${new Date().toISOString()}  |  Transactions: ${rows.length}`);

    doc.moveDown(1);
    doc.fontSize(9).fillColor("#0F172A");

    if (rows.length === 0) {
      doc.text("No transactions found for the selected filters.");
      return;
    }

    for (const t of rows) {
      doc
        .font("Helvetica-Bold")
        .text(`${t.createdAt.toISOString().slice(0, 10)}  |  ${t.reference}  |  ${formatMinorUnits(t.amountMinor)}`)
        .font("Helvetica")
        .fillColor("#475569")
        .text(`   ${t.type} (${t.status}) — ${t.sourceLabel} -> ${t.destinationLabel} | ${t.description}`)
        .fillColor("#0F172A")
        .moveDown(0.35);
    }
  });
}
