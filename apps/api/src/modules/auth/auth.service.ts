import crypto from "node:crypto";
import type { User } from "@prisma/client";
import { getEmailProvider } from "../../adapters/email/index.js";
import {
  buildPasswordResetEmail,
  buildVerificationEmail,
} from "../../adapters/email/templates.js";
import { getEnv } from "../../config/env.js";
import { recordAuditLog } from "../../lib/audit.js";
import {
  generateRandomToken,
  hashPassword,
  sha256,
  verifyPassword,
} from "../../lib/crypto.js";
import { AppError } from "../../lib/errors.js";
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "../../lib/jwt.js";
import { logger } from "../../lib/logger.js";
import { prisma } from "../../lib/prisma.js";
import type { LoginInput, RegisterInput, UpdateProfileInput } from "./auth.schemas.js";

const EMAIL_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface RequestMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}

export function toPublicUser(user: User) {
  return {
    id: user.id,
    role: user.role,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    emailVerified: user.emailVerifiedAt !== null,
    hasPassword: user.passwordHash.length > 0,
    countryCode: user.countryCode,
    phoneNumber: user.phoneNumber,
    expectedSalaryDay: user.expectedSalaryDay,
    kycStatus: user.kycStatus,
    notificationPrefs: user.notificationPrefs,
    createdAt: user.createdAt.toISOString(),
  };
}

async function sendVerificationEmailForUser(user: User): Promise<void> {
  const code = crypto.randomInt(100000, 1000000).toString();
  const tokenHash = sha256(`${user.email.toLowerCase()}:${code}`);
  const expiresAt = new Date(Date.now() + EMAIL_TOKEN_TTL_MS);

  await prisma.emailVerificationToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt,
    },
  });

  const verifyUrl = `${getEnv().APP_URL}/verify-email?token=${code}&email=${encodeURIComponent(user.email)}`;
  const template = buildVerificationEmail(user.firstName, verifyUrl, code);

  try {
    await getEmailProvider().send({
      to: user.email,
      ...template,
    });
  } catch (err) {
    logger.error({ err, userId: user.id }, "Failed to send verification email");
  }
}

async function issueSessionTokens(user: User, meta: RequestMeta) {
  const rawSessionSecret = generateRandomToken(32);
  const session = await prisma.refreshSession.create({
    data: {
      userId: user.id,
      tokenHash: sha256(rawSessionSecret),
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    },
  });

  const accessToken = signAccessToken({
    sub: user.id,
    role: user.role,
    email: user.email,
  });

  const refreshToken = signRefreshToken({
    sub: user.id,
    sid: session.id,
  });

  await prisma.refreshSession.update({
    where: { id: session.id },
    data: { tokenHash: sha256(refreshToken) },
  });

  return { accessToken, refreshToken };
}

export async function registerUser(input: RegisterInput, meta: RequestMeta) {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) {
    throw new AppError(409, "EMAIL_ALREADY_REGISTERED", "An account with this email already exists.");
  }

  const passwordHash = input.password ? await hashPassword(input.password) : "";
  const user = await prisma.user.create({
    data: {
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      passwordHash,
      role: "CUSTOMER",
    },
  });

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    action: "AUTH_REGISTER",
    resourceType: "User",
    resourceId: user.id,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  await sendVerificationEmailForUser(user);

  const tokens = await issueSessionTokens(user, meta);
  return { user: toPublicUser(user), ...tokens };
}

export async function verifyUserEmail(rawToken: string, meta: RequestMeta, email?: string) {
  const candidateHashes = email
    ? [sha256(`${email.toLowerCase()}:${rawToken}`), sha256(rawToken)]
    : [sha256(rawToken)];

  const record = await prisma.emailVerificationToken.findFirst({
    where: { tokenHash: { in: candidateHashes } },
    include: { user: true },
  });

  if (!record || record.usedAt || record.expiresAt < new Date()) {
    throw new AppError(400, "INVALID_OR_EXPIRED_TOKEN", "Verification code is invalid or has expired.");
  }

  const updatedUser = await prisma.$transaction(async (tx) => {
    await tx.emailVerificationToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    });

    const user = await tx.user.update({
      where: { id: record.userId },
      data: { emailVerifiedAt: record.user.emailVerifiedAt ?? new Date() },
    });

    await recordAuditLog(
      {
        actorUserId: user.id,
        actorRole: user.role,
        action: "AUTH_EMAIL_VERIFIED",
        resourceType: "User",
        resourceId: user.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx
    );

    return user;
  });

  return { user: toPublicUser(updatedUser) };
}

export async function setInitialPassword(userId: string, newPassword: string, meta: RequestMeta) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.deletedAt) {
    throw new AppError(404, "USER_NOT_FOUND", "User not found");
  }
  if (user.passwordHash.length > 0) {
    throw new AppError(400, "PASSWORD_ALREADY_SET", "Password is already set. Use Forgot Password to change it.");
  }

  const passwordHash = await hashPassword(newPassword);
  const updatedUser = await prisma.user.update({
    where: { id: userId },
    data: { passwordHash },
  });

  await recordAuditLog({
    actorUserId: updatedUser.id,
    actorRole: updatedUser.role,
    action: "AUTH_PASSWORD_SET",
    resourceType: "User",
    resourceId: updatedUser.id,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  return { user: toPublicUser(updatedUser) };
}

export async function resendVerificationEmail(email: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  // Always return success to avoid email enumeration
  if (!user || user.emailVerifiedAt !== null) {
    return { sent: true };
  }

  await sendVerificationEmailForUser(user);
  return { sent: true };
}

export async function loginUser(
  input: LoginInput,
  meta: RequestMeta,
  options?: { requireAdmin?: boolean; requireCustomer?: boolean }
) {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  if (!user || user.deletedAt) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
  }

  if (!user.passwordHash) {
    throw new AppError(
      401,
      "PASSWORD_NOT_SET",
      "Please complete your account setup or use Forgot Password to set a password."
    );
  }

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
  }

  if (options?.requireAdmin && user.role !== "ADMIN") {
    await recordAuditLog({
      actorUserId: user.id,
      actorRole: user.role,
      action: "ADMIN_LOGIN_DENIED",
      resourceType: "User",
      resourceId: user.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    throw new AppError(
      403,
      "ADMIN_REQUIRED",
      "Administrator access required. This account does not have admin privileges."
    );
  }

  if (options?.requireCustomer && user.role === "ADMIN") {
    await recordAuditLog({
      actorUserId: user.id,
      actorRole: user.role,
      action: "CUSTOMER_LOGIN_DENIED_ADMIN",
      resourceType: "User",
      resourceId: user.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    throw new AppError(
      403,
      "USE_ADMIN_PORTAL",
      "Administrator accounts must sign in through the Admin Portal (/admin/login)."
    );
  }

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    action: options?.requireAdmin ? "ADMIN_LOGIN" : "AUTH_LOGIN",
    resourceType: "User",
    resourceId: user.id,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  const tokens = await issueSessionTokens(user, meta);
  return { user: toPublicUser(user), ...tokens };
}

export async function refreshUserSession(rawRefreshToken: string | undefined, meta: RequestMeta) {
  if (!rawRefreshToken) {
    throw new AppError(401, "UNAUTHORIZED", "Missing refresh token");
  }

  let payload;
  try {
    payload = verifyRefreshToken(rawRefreshToken);
  } catch {
    throw new AppError(401, "UNAUTHORIZED", "Invalid or expired refresh token");
  }

  const session = await prisma.refreshSession.findUnique({
    where: { id: payload.sid },
    include: { user: true },
  });

  const tokenHash = sha256(rawRefreshToken);
  if (
    !session ||
    session.revokedAt !== null ||
    session.expiresAt < new Date() ||
    session.tokenHash !== tokenHash ||
    session.user.deletedAt !== null
  ) {
    throw new AppError(401, "UNAUTHORIZED", "Refresh session is no longer valid");
  }

  // Rotate refresh session
  await prisma.refreshSession.update({
    where: { id: session.id },
    data: { revokedAt: new Date() },
  });

  const tokens = await issueSessionTokens(session.user, meta);
  return { user: toPublicUser(session.user), ...tokens };
}

export async function logoutUser(rawRefreshToken: string | undefined, meta: RequestMeta) {
  if (!rawRefreshToken) {
    return;
  }

  const tokenHash = sha256(rawRefreshToken);
  const session = await prisma.refreshSession.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (session && !session.revokedAt) {
    await prisma.refreshSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });

    await recordAuditLog({
      actorUserId: session.userId,
      actorRole: session.user.role,
      action: "AUTH_LOGOUT",
      resourceType: "RefreshSession",
      resourceId: session.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
  }
}

export async function requestPasswordReset(email: string, meta: RequestMeta) {
  const user = await prisma.user.findUnique({ where: { email } });
  // Always succeed to avoid email enumeration
  if (!user || user.deletedAt) {
    return { sent: true };
  }

  const rawToken = generateRandomToken(32);
  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash: sha256(rawToken),
      expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
    },
  });

  const resetPath = user.role === "ADMIN" ? "/admin/reset-password" : "/reset-password";
  const resetUrl = `${getEnv().APP_URL}${resetPath}?token=${rawToken}`;
  const template = buildPasswordResetEmail(user.firstName, resetUrl);

  try {
    await getEmailProvider().send({ to: user.email, ...template });
  } catch (err) {
    logger.error({ err, userId: user.id }, "Failed to send password reset email");
  }

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    action: "AUTH_PASSWORD_RESET_REQUESTED",
    resourceType: "User",
    resourceId: user.id,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  return { sent: true };
}

export async function resetUserPassword(rawToken: string, newPassword: string, meta: RequestMeta) {
  const tokenHash = sha256(rawToken);
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!record || record.usedAt || record.expiresAt < new Date()) {
    throw new AppError(400, "INVALID_OR_EXPIRED_TOKEN", "Password reset link is invalid or has expired.");
  }

  const passwordHash = await hashPassword(newPassword);

  await prisma.$transaction(async (tx) => {
    await tx.passwordResetToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    });

    await tx.user.update({
      where: { id: record.userId },
      data: { passwordHash },
    });

    // Revoke all active refresh sessions after password reset
    await tx.refreshSession.updateMany({
      where: { userId: record.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await recordAuditLog(
      {
        actorUserId: record.userId,
        actorRole: record.user.role,
        action: "AUTH_PASSWORD_RESET_COMPLETED",
        resourceType: "User",
        resourceId: record.userId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx
    );
  });

  return { reset: true };
}

export async function getCurrentUser(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.deletedAt) {
    throw new AppError(404, "USER_NOT_FOUND", "User not found");
  }
  return toPublicUser(user);
}

export async function updateUserProfile(
  userId: string,
  input: UpdateProfileInput,
  meta: RequestMeta
) {
  let mergedPrefs: Record<string, unknown> | undefined;
  if (input.notificationPrefs !== undefined) {
    const existing = await prisma.user.findUnique({
      where: { id: userId },
      select: { notificationPrefs: true },
    });
    const currentPrefs =
      existing?.notificationPrefs &&
      typeof existing.notificationPrefs === "object" &&
      !Array.isArray(existing.notificationPrefs)
        ? (existing.notificationPrefs as Record<string, unknown>)
        : {};
    mergedPrefs = { ...currentPrefs, ...input.notificationPrefs };
  }

  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(input.firstName !== undefined ? { firstName: input.firstName } : {}),
      ...(input.lastName !== undefined ? { lastName: input.lastName } : {}),
      ...(input.countryCode !== undefined ? { countryCode: input.countryCode } : {}),
      ...(input.phoneNumber !== undefined ? { phoneNumber: input.phoneNumber } : {}),
      ...(input.expectedSalaryDay !== undefined
        ? { expectedSalaryDay: input.expectedSalaryDay }
        : {}),
      ...(mergedPrefs !== undefined ? { notificationPrefs: mergedPrefs as object } : {}),
    },
  });

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    action: "USER_PROFILE_UPDATED",
    resourceType: "User",
    resourceId: user.id,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    metadata: { updatedFields: Object.keys(input) },
  });

  return toPublicUser(user);
}

export async function changeUserPassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
  meta: RequestMeta
) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.deletedAt) {
    throw new AppError(404, "USER_NOT_FOUND", "User not found");
  }

  if (user.passwordHash.length > 0) {
    const matches = await verifyPassword(currentPassword, user.passwordHash);
    if (!matches) {
      throw new AppError(400, "INVALID_PASSWORD", "Current password is incorrect.");
    }
  }

  const passwordHash = await hashPassword(newPassword);
  const currentPrefs =
    user.notificationPrefs &&
    typeof user.notificationPrefs === "object" &&
    !Array.isArray(user.notificationPrefs)
      ? (user.notificationPrefs as Record<string, unknown>)
      : {};
  const updatedPrefs = {
    ...currentPrefs,
    passwordUpdatedAt: new Date().toISOString(),
  };

  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      passwordHash,
      notificationPrefs: updatedPrefs as object,
    },
  });

  await recordAuditLog({
    actorUserId: updated.id,
    actorRole: updated.role,
    action: "AUTH_PASSWORD_CHANGED",
    resourceType: "User",
    resourceId: updated.id,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  return { user: toPublicUser(updated) };
}
