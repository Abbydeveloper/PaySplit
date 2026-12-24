import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { logger } from "./logger.js";

export interface RequestWithId extends Request {
  requestId?: string;
}

const SAFE_5XX_MESSAGES: Record<string, string> = {
  PAYMENT_SERVICE_UNAVAILABLE: "Payment service is temporarily unavailable. Please try again shortly.",
  PAYMENT_PROVIDER_NOT_CONFIGURED: "Payment service is temporarily unavailable. Please try again shortly.",
  PAYMENT_PROVIDER_AUTH_ERROR: "Payment service is temporarily unavailable. Please try again shortly.",
  PAYMENT_PROVIDER_ERROR: "Payment service is temporarily unavailable. Please try again shortly.",
  VIRTUAL_ACCOUNT_PROVISION_FAILED: "We couldn't provision your salary account right now. Please try again shortly.",
  KYC_SERVICE_UNAVAILABLE: "Identity verification service is temporarily unavailable. Please try again shortly.",
  KYC_PROVIDER_NOT_CONFIGURED: "Identity verification service is temporarily unavailable. Please try again shortly.",
  KYC_PROVIDER_ERROR: "Identity verification service is temporarily unavailable. Please try again shortly.",
  KYC_LIVENESS_ERROR: "Identity verification service is temporarily unavailable. Please try again shortly.",
};

const DEFAULT_5XX_MESSAGE = "Something went wrong on our end. Please try again shortly.";

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header("x-request-id");
  const requestId =
    incoming && /^[A-Za-z0-9_-]{8,64}$/.test(incoming)
      ? incoming
      : `req_${crypto.randomBytes(6).toString("hex")}`;
  (req as RequestWithId).requestId = requestId;
  res.setHeader("X-Request-Id", requestId);
  next();
}

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;
  readonly internalMessage?: string;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: unknown,
    internalMessage?: string
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.internalMessage = internalMessage;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export function notFoundHandler(req: Request, res: Response): void {
  const requestId = (req as RequestWithId).requestId;
  res.status(404).json({
    error: {
      code: "NOT_FOUND",
      message: "The requested resource was not found.",
      ...(requestId ? { requestId } : {}),
    },
  });
}

function isPrismaKnownError(err: unknown): err is { code: string; meta?: unknown; message: string } {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    typeof (err as { code?: unknown }).code === "string" &&
    /^P\d{4}$/.test((err as { code: string }).code)
  );
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const requestId = (req as RequestWithId).requestId;

  if (err instanceof ZodError) {
    const flattened = err.flatten();
    res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Please check your input and try again.",
        details: { fieldErrors: flattened.fieldErrors },
        ...(requestId ? { requestId } : {}),
      },
    });
    return;
  }

  if (err instanceof SyntaxError && "body" in err) {
    res.status(400).json({
      error: {
        code: "INVALID_JSON",
        message: "Invalid request payload.",
        ...(requestId ? { requestId } : {}),
      },
    });
    return;
  }

  if (isPrismaKnownError(err)) {
    if (err.code === "P2002") {
      res.status(409).json({
        error: {
          code: "CONFLICT",
          message: "A record with these details already exists.",
          ...(requestId ? { requestId } : {}),
        },
      });
      return;
    }
    if (err.code === "P2025") {
      res.status(404).json({
        error: {
          code: "NOT_FOUND",
          message: "The requested resource was not found.",
          ...(requestId ? { requestId } : {}),
        },
      });
      return;
    }
    logger.error(
      { err, prismaCode: err.code, requestId, path: req.path, method: req.method },
      "Database error"
    );
    res.status(500).json({
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: DEFAULT_5XX_MESSAGE,
        ...(requestId ? { requestId } : {}),
      },
    });
    return;
  }

  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error(
        {
          code: err.code,
          statusCode: err.statusCode,
          message: err.message,
          internalMessage: err.internalMessage,
          details: err.details,
          requestId,
          path: req.path,
          method: req.method,
        },
        "Server application error"
      );
      res.status(err.statusCode).json({
        error: {
          code: err.code,
          message: SAFE_5XX_MESSAGES[err.code] ?? DEFAULT_5XX_MESSAGE,
          ...(requestId ? { requestId } : {}),
        },
      });
      return;
    }

    if (err.internalMessage) {
      logger.warn(
        {
          code: err.code,
          statusCode: err.statusCode,
          internalMessage: err.internalMessage,
          requestId,
          path: req.path,
          method: req.method,
        },
        "Client application error"
      );
    }

    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
        ...(requestId ? { requestId } : {}),
      },
    });
    return;
  }

  logger.error({ err, requestId, path: req.path, method: req.method }, "Unhandled server error");
  res.status(500).json({
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: DEFAULT_5XX_MESSAGE,
      ...(requestId ? { requestId } : {}),
    },
  });
}
