import type { NextFunction, Response } from "express";
import { describe, expect, it, vi } from "vitest";
import { AppError } from "../lib/errors.js";
import {
  type AuthenticatedRequest,
  requireAdmin,
  requireEmailVerified,
  requireKycApproved,
} from "./auth.middleware.js";

const mockRes = {} as Response;

describe("auth authorization middleware", () => {
  it("blocks unverified email on requireEmailVerified", () => {
    const req = {
      user: {
        id: "u1",
        role: "CUSTOMER",
        email: "a@b.com",
        emailVerified: false,
        kycStatus: "NOT_STARTED",
      },
    } as AuthenticatedRequest;
    const next = vi.fn() as NextFunction;
    expect(() => requireEmailVerified(req, mockRes, next)).toThrow(AppError);
    expect(next).not.toHaveBeenCalled();
  });

  it("blocks non-APPROVED KYC on requireKycApproved", () => {
    const req = {
      user: {
        id: "u1",
        role: "CUSTOMER",
        email: "a@b.com",
        emailVerified: true,
        kycStatus: "PENDING_REVIEW",
      },
    } as AuthenticatedRequest;
    const next = vi.fn() as NextFunction;
    expect(() => requireKycApproved(req, mockRes, next)).toThrow(AppError);
    expect(next).not.toHaveBeenCalled();
  });

  it("allows APPROVED KYC on requireKycApproved", () => {
    const req = {
      user: {
        id: "u1",
        role: "CUSTOMER",
        email: "a@b.com",
        emailVerified: true,
        kycStatus: "APPROVED",
      },
    } as AuthenticatedRequest;
    const next = vi.fn() as NextFunction;
    requireKycApproved(req, mockRes, next);
    expect(next).toHaveBeenCalledOnce();
  });

  it("blocks CUSTOMER role on requireAdmin", () => {
    const req = {
      user: {
        id: "u1",
        role: "CUSTOMER",
        email: "a@b.com",
        emailVerified: true,
        kycStatus: "APPROVED",
      },
    } as AuthenticatedRequest;
    const next = vi.fn() as NextFunction;
    expect(() => requireAdmin(req, mockRes, next)).toThrow(AppError);
    expect(next).not.toHaveBeenCalled();
  });
});
