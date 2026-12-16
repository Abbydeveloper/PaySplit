import type { KycStatus, UserRole } from "@prisma/client";
import type { NextFunction, Request, Response } from "express";
import rateLimit from "express-rate-limit";
import { AppError } from "../lib/errors.js";
import { verifyAccessToken } from "../lib/jwt.js";
import { prisma } from "../lib/prisma.js";

export interface AuthenticatedUser {
  id: string;
  role: UserRole;
  email: string;
  emailVerified: boolean;
  kycStatus: KycStatus;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === "test" ? 1000 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: "RATE_LIMITED",
      message: "Too many authentication attempts. Please try again later.",
    },
  },
});

export async function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    throw new AppError(401, "UNAUTHORIZED", "Missing or invalid authorization token");
  }

  const token = header.slice("Bearer ".length).trim();
  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    throw new AppError(401, "UNAUTHORIZED", "Access token is invalid or expired");
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: {
      id: true,
      role: true,
      email: true,
      emailVerifiedAt: true,
      kycStatus: true,
      deletedAt: true,
    },
  });

  if (!user || user.deletedAt) {
    throw new AppError(401, "UNAUTHORIZED", "Account not found or inactive");
  }

  req.user = {
    id: user.id,
    role: user.role,
    email: user.email,
    emailVerified: user.emailVerifiedAt !== null,
    kycStatus: user.kycStatus,
  };

  next();
}

export function requireEmailVerified(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required");
  }
  if (!req.user.emailVerified) {
    throw new AppError(
      403,
      "EMAIL_NOT_VERIFIED",
      "Please verify your email address before continuing."
    );
  }
  next();
}

export function requireKycApproved(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required");
  }
  if (!req.user.emailVerified) {
    throw new AppError(
      403,
      "EMAIL_NOT_VERIFIED",
      "Verify your email and complete KYC before performing financial actions."
    );
  }
  if (req.user.kycStatus !== "APPROVED") {
    throw new AppError(
      403,
      "KYC_REQUIRED",
      "Complete identity verification (KYC) before performing this financial action.",
      { kycStatus: req.user.kycStatus }
    );
  }
  next();
}

export function requireAdmin(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required");
  }
  if (req.user.role !== "ADMIN") {
    throw new AppError(403, "FORBIDDEN", "Administrator access required");
  }
  next();
}
