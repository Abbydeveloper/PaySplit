import { type Request, Router } from "express";
import {
  clearRefreshCookie,
  REFRESH_COOKIE_NAME,
  setRefreshCookie,
} from "../../lib/jwt.js";
import {
  type AuthenticatedRequest,
  authRateLimiter,
  requireAuth,
  requireEmailVerified,
} from "../../middleware/auth.middleware.js";
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  setPasswordSchema,
  updateProfileSchema,
  verifyEmailSchema,
} from "./auth.schemas.js";
import {
  changeUserPassword,
  getCurrentUser,
  loginUser,
  logoutUser,
  refreshUserSession,
  registerUser,
  requestPasswordReset,
  resendVerificationEmail,
  resetUserPassword,
  setInitialPassword,
  updateUserProfile,
  verifyUserEmail,
} from "./auth.service.js";

export const authRouter = Router();

function getRequestMeta(req: Request) {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
  };
}

authRouter.post("/register", authRateLimiter, async (req, res) => {
  const input = registerSchema.parse(req.body);
  const { user, accessToken, refreshToken } = await registerUser(input, getRequestMeta(req));
  setRefreshCookie(res, refreshToken);
  res.status(201).json({ user, accessToken });
});

authRouter.post("/verify-email", authRateLimiter, async (req, res) => {
  const { token, email } = verifyEmailSchema.parse(req.body);
  const result = await verifyUserEmail(token, getRequestMeta(req), email);
  res.status(200).json(result);
});

authRouter.post(
  "/set-password",
  authRateLimiter,
  requireAuth,
  requireEmailVerified,
  async (req: AuthenticatedRequest, res) => {
    const { password } = setPasswordSchema.parse(req.body);
    const result = await setInitialPassword(req.user!.id, password, getRequestMeta(req));
    res.status(200).json(result);
  }
);

authRouter.post("/resend-verification", authRateLimiter, async (req, res) => {
  const { email } = resendVerificationSchema.parse(req.body);
  const result = await resendVerificationEmail(email);
  res.status(200).json(result);
});

authRouter.post("/login", authRateLimiter, async (req, res) => {
  const input = loginSchema.parse(req.body);
  const { user, accessToken, refreshToken } = await loginUser(input, getRequestMeta(req), {
    requireCustomer: true,
  });
  setRefreshCookie(res, refreshToken);
  res.status(200).json({ user, accessToken });
});

authRouter.post("/admin/login", authRateLimiter, async (req, res) => {
  const input = loginSchema.parse(req.body);
  const { user, accessToken, refreshToken } = await loginUser(input, getRequestMeta(req), {
    requireAdmin: true,
  });
  setRefreshCookie(res, refreshToken);
  res.status(200).json({ user, accessToken });
});

authRouter.post("/refresh", authRateLimiter, async (req, res) => {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  const { user, accessToken, refreshToken } = await refreshUserSession(
    rawToken,
    getRequestMeta(req)
  );
  setRefreshCookie(res, refreshToken);
  res.status(200).json({ user, accessToken });
});

authRouter.post("/logout", async (req, res) => {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  await logoutUser(rawToken, getRequestMeta(req));
  clearRefreshCookie(res);
  res.status(204).send();
});

authRouter.post("/forgot-password", authRateLimiter, async (req, res) => {
  const { email } = forgotPasswordSchema.parse(req.body);
  const result = await requestPasswordReset(email, getRequestMeta(req));
  res.status(200).json(result);
});

authRouter.post("/reset-password", authRateLimiter, async (req, res) => {
  const { token, password } = resetPasswordSchema.parse(req.body);
  const result = await resetUserPassword(token, password, getRequestMeta(req));
  res.status(200).json(result);
});

authRouter.get("/me", requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = await getCurrentUser(req.user!.id);
  res.status(200).json({ user });
});

authRouter.patch(
  "/profile",
  requireAuth,
  requireEmailVerified,
  async (req: AuthenticatedRequest, res) => {
    const input = updateProfileSchema.parse(req.body);
    const user = await updateUserProfile(req.user!.id, input, getRequestMeta(req));
    res.status(200).json({ user });
  }
);

authRouter.post(
  "/change-password",
  authRateLimiter,
  requireAuth,
  requireEmailVerified,
  async (req: AuthenticatedRequest, res) => {
    const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
    const result = await changeUserPassword(
      req.user!.id,
      currentPassword,
      newPassword,
      getRequestMeta(req)
    );
    res.status(200).json(result);
  }
);
