import type { KycRecord, KycStatus, Prisma } from "@prisma/client";
import { getEmailProvider } from "../../adapters/email/index.js";
import {
  getVerificationProviderByName,
  getVerificationProviderForCountry,
} from "../../adapters/kyc/region-router.js";
import { recordAuditLog } from "../../lib/audit.js";
import { encryptPii, maskIdentifier } from "../../lib/crypto.js";
import { AppError } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { prisma } from "../../lib/prisma.js";
import type { RequestMeta } from "../auth/auth.service.js";
import { ensureSalaryAccountProvisioned } from "../salary-account/salary-account.service.js";
import type { SubmitIdentityInput, SubmitLivenessRequest } from "./kyc.schemas.js";

function toPublicKycRecord(record: KycRecord) {
  return {
    id: record.id,
    provider: record.provider,
    countryCode: record.countryCode,
    idType: record.idType,
    idNumberMasked: record.idNumberMasked,
    livenessStatus: record.livenessStatus,
    status: record.status,
    rejectionReason: record.rejectionReason,
    submittedAt: record.submittedAt.toISOString(),
    reviewedAt: record.reviewedAt?.toISOString() ?? null,
  };
}

function getNextStepGuidance(status: KycStatus, hasRecord: boolean): string {
  switch (status) {
    case "APPROVED":
      return "Your identity is verified. You can now provision your dedicated salary account and activate split rules.";
    case "IN_PROGRESS":
      return hasRecord
        ? "Identity submitted. Complete the liveness selfie check to finish verification."
        : "Submit your identity document to start verification.";
    case "PENDING_REVIEW":
      return "Your verification is under review. We'll notify you as soon as a decision is ready.";
    case "ACTION_REQUIRED":
      return "Additional action is required. Please retry the liveness check or resubmit your details.";
    case "REJECTED":
      return "Verification was rejected. Review the reason and submit valid identity details.";
    case "REVERIFICATION_REQUIRED":
      return "Re-verification is required to restore restricted financial actions.";
    default:
      return "Submit your BVN or NIN (Nigeria) or supported international ID to begin KYC.";
  }
}

interface NotifyKycOutcomeInput {
  userId: string;
  email: string;
  firstName: string;
  status: KycStatus;
  recordId: string;
  rejectionReason?: string | null;
}

async function notifyKycOutcome(input: NotifyKycOutcomeInput) {
  const { userId, email, firstName, status, recordId, rejectionReason } = input;
  if (status !== "APPROVED" && status !== "REJECTED") {
    return;
  }

  const isApproved = status === "APPROVED";
  const title = isApproved ? "Identity verification approved" : "Identity verification rejected";
  const body = isApproved
    ? "Your KYC verification is complete. Dedicated salary account provisioning and automated splits are now unlocked."
    : `Your KYC verification was not approved.${rejectionReason ? ` Reason: ${rejectionReason}` : ""}`;

  try {
    await prisma.notification.upsert({
      where: { eventKey: `kyc:${recordId}:${status}` },
      update: {},
      create: {
        userId,
        eventKey: `kyc:${recordId}:${status}`,
        type: "KYC_STATUS",
        title,
        body,
      },
    });
  } catch (err) {
    logger.error({ err, userId, recordId }, "Failed to create KYC notification");
  }

  try {
    await getEmailProvider().send({
      to: email,
      subject: `PaySplit: ${title}`,
      text: `Hi ${firstName}, ${body}`,
      html: `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;"><h2>${title}</h2><p>Hi ${firstName},</p><p>${body}</p></div>`,
    });
  } catch (err) {
    logger.error({ err, userId, recordId }, "Failed to send KYC outcome email");
  }
}

export async function getKycStatusForUser(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, countryCode: true, kycStatus: true },
  });
  if (!user) {
    throw new AppError(404, "USER_NOT_FOUND", "User not found");
  }

  const latestRecord = await prisma.kycRecord.findFirst({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });

  return {
    kycStatus: user.kycStatus,
    countryCode: user.countryCode,
    nextStep: getNextStepGuidance(user.kycStatus, latestRecord !== null),
    latestRecord: latestRecord ? toPublicKycRecord(latestRecord) : null,
  };
}

export async function submitIdentityVerification(
  userId: string,
  input: SubmitIdentityInput,
  meta: RequestMeta
) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.deletedAt) {
    throw new AppError(404, "USER_NOT_FOUND", "User not found");
  }
  if (!user.countryCode) {
    throw new AppError(
      400,
      "PROFILE_INCOMPLETE",
      "Complete your profile setup (country and phone number) before starting KYC."
    );
  }
  if (user.kycStatus === "APPROVED") {
    throw new AppError(409, "KYC_ALREADY_APPROVED", "Your identity is already verified.");
  }
  if (user.countryCode === "NG" && input.idType !== "BVN" && input.idType !== "NIN") {
    throw new AppError(400, "INVALID_ID_TYPE", "Nigeria verification requires BVN or NIN.");
  }

  const provider = getVerificationProviderForCountry(user.countryCode);
  const startResult = await provider.startKyc({
    userId: user.id,
    countryCode: user.countryCode,
    idType: input.idType,
    idNumber: input.idNumber,
    firstName: user.firstName,
    lastName: user.lastName,
    dateOfBirth: input.dateOfBirth,
    phoneNumber: user.phoneNumber ?? undefined,
  });

  const record = await prisma.$transaction(async (tx) => {
    const created = await tx.kycRecord.create({
      data: {
        userId: user.id,
        provider: startResult.provider,
        providerReference: startResult.providerReference,
        countryCode: user.countryCode!,
        idType: input.idType,
        idNumberEncrypted: encryptPii(input.idNumber),
        idNumberMasked: maskIdentifier(input.idNumber, 4),
        livenessStatus: startResult.livenessRequired ? "PENDING" : "NOT_STARTED",
        status: startResult.status,
        metadata: (startResult.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });

    await tx.user.update({
      where: { id: user.id },
      data: { kycStatus: startResult.status },
    });

    await recordAuditLog(
      {
        actorUserId: user.id,
        actorRole: user.role,
        action: "KYC_IDENTITY_SUBMITTED",
        resourceType: "KycRecord",
        resourceId: created.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { provider: startResult.provider, idType: input.idType, status: startResult.status },
      },
      tx
    );

    return created;
  });

  return {
    kycStatus: record.status,
    nextStep: getNextStepGuidance(record.status, true),
    record: toPublicKycRecord(record),
  };
}

export async function submitLivenessVerification(
  userId: string,
  input: SubmitLivenessRequest,
  meta: RequestMeta
) {
  const record = await prisma.kycRecord.findFirst({
    where: { id: input.kycRecordId, userId },
    include: { user: true },
  });

  if (!record) {
    throw new AppError(404, "KYC_RECORD_NOT_FOUND", "KYC record not found.");
  }
  if (!record.providerReference) {
    throw new AppError(400, "KYC_MISSING_REFERENCE", "Identity step must be completed before liveness.");
  }
  if (record.status === "APPROVED") {
    return {
      kycStatus: record.status,
      nextStep: getNextStepGuidance(record.status, true),
      record: toPublicKycRecord(record),
    };
  }

  const provider = getVerificationProviderByName(record.provider);
  const result = await provider.submitLiveness({
    providerReference: record.providerReference,
    selfieBase64: input.selfieBase64,
  });

  const updated = await prisma.$transaction(async (tx) => {
    const nextRecord = await tx.kycRecord.update({
      where: { id: record.id },
      data: {
        livenessStatus: result.livenessPassed
          ? "PASSED"
          : result.status === "PENDING_REVIEW"
            ? "PENDING"
            : "FAILED",
        status: result.status,
        rejectionReason: result.rejectionReason ?? null,
        reviewedAt:
          result.status === "APPROVED" || result.status === "REJECTED" ? new Date() : null,
      },
    });

    await tx.user.update({
      where: { id: userId },
      data: { kycStatus: result.status },
    });

    await recordAuditLog(
      {
        actorUserId: userId,
        actorRole: record.user.role,
        action: "KYC_LIVENESS_SUBMITTED",
        resourceType: "KycRecord",
        resourceId: record.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          provider: record.provider,
          livenessPassed: result.livenessPassed,
          status: result.status,
        },
      },
      tx
    );

    return nextRecord;
  });

  if (updated.status === "APPROVED") {
    await ensureSalaryAccountProvisioned(userId, meta);
  }

  await notifyKycOutcome({
    userId,
    email: record.user.email,
    firstName: record.user.firstName,
    status: updated.status,
    recordId: updated.id,
    rejectionReason: updated.rejectionReason,
  });

  return {
    kycStatus: updated.status,
    nextStep: getNextStepGuidance(updated.status, true),
    record: toPublicKycRecord(updated),
  };
}

export async function processKycWebhook(
  providerName: string,
  rawBody: Buffer,
  signatureHeader: string | undefined,
  payload: unknown
) {
  const provider = getVerificationProviderByName(providerName);
  const signatureValid = provider.verifyWebhookSignature(rawBody, signatureHeader);
  if (!signatureValid) {
    throw new AppError(401, "INVALID_WEBHOOK_SIGNATURE", "Invalid KYC webhook signature");
  }

  const event = provider.parseWebhookEvent(payload);

  // Deduplicate webhook delivery
  const existingEvent = await prisma.webhookEvent.findUnique({
    where: { eventId: event.eventId },
  });
  if (existingEvent?.processedAt) {
    return { duplicate: true };
  }

  await prisma.webhookEvent.upsert({
    where: { eventId: event.eventId },
    update: {},
    create: {
      provider: provider.name,
      eventId: event.eventId,
      eventType: `KYC_${event.status}`,
      payload: payload as Prisma.InputJsonValue,
      signatureValid: true,
    },
  });

  const record = await prisma.kycRecord.findUnique({
    where: { providerReference: event.providerReference },
    include: { user: true },
  });

  if (!record) {
    await prisma.webhookEvent.update({
      where: { eventId: event.eventId },
      data: { processedAt: new Date(), processingError: "KYC record not found" },
    });
    return { processed: false };
  }

  // Prevent status regression once finalized as APPROVED
  if (record.status === "APPROVED" && event.status !== "REVERIFICATION_REQUIRED") {
    await prisma.webhookEvent.update({
      where: { eventId: event.eventId },
      data: { processedAt: new Date() },
    });
    return { processed: true, ignoredRegression: true };
  }

  await prisma.$transaction(async (tx) => {
    await tx.kycRecord.update({
      where: { id: record.id },
      data: {
        status: event.status,
        livenessStatus: event.livenessPassed ? "PASSED" : record.livenessStatus,
        rejectionReason: event.rejectionReason ?? record.rejectionReason,
        reviewedAt:
          event.status === "APPROVED" || event.status === "REJECTED" ? new Date() : record.reviewedAt,
      },
    });

    await tx.user.update({
      where: { id: record.userId },
      data: { kycStatus: event.status },
    });

    await tx.webhookEvent.update({
      where: { eventId: event.eventId },
      data: { processedAt: new Date() },
    });

    await recordAuditLog(
      {
        actorUserId: record.userId,
        actorRole: "SYSTEM",
        action: "KYC_WEBHOOK_PROCESSED",
        resourceType: "KycRecord",
        resourceId: record.id,
        metadata: { provider: provider.name, status: event.status, eventId: event.eventId },
      },
      tx
    );
  });

  if (event.status === "APPROVED") {
    await ensureSalaryAccountProvisioned(record.userId);
  }

  await notifyKycOutcome({
    userId: record.userId,
    email: record.user.email,
    firstName: record.user.firstName,
    status: event.status,
    recordId: record.id,
    rejectionReason: event.rejectionReason,
  });

  return { processed: true };
}
