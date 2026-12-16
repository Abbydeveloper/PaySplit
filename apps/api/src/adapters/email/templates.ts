export function buildVerificationEmail(firstName: string, verifyUrl: string) {
  return {
    subject: "Verify your PaySplit email address",
    text: `Hi ${firstName}, verify your PaySplit email address by opening this link: ${verifyUrl} (expires in 24 hours).`,
    html: `
      <div style="font-family: sans-serif; max-width: 560px; margin: 0 auto;">
        <h2>Welcome to PaySplit, ${firstName}</h2>
        <p>Please verify your email address to unlock your dashboard and continue onboarding.</p>
        <p style="margin: 24px 0;">
          <a href="${verifyUrl}" style="background:#0f172a;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600;">
            Verify Email Address
          </a>
        </p>
        <p style="color:#64748b;font-size:13px;">This link expires in 24 hours. If you did not sign up for PaySplit, you can ignore this email.</p>
      </div>
    `,
  };
}

export function buildPasswordResetEmail(firstName: string, resetUrl: string) {
  return {
    subject: "Reset your PaySplit password",
    text: `Hi ${firstName}, reset your PaySplit password here: ${resetUrl} (expires in 1 hour).`,
    html: `
      <div style="font-family: sans-serif; max-width: 560px; margin: 0 auto;">
        <h2>Password Reset Request</h2>
        <p>Hi ${firstName}, we received a request to reset your PaySplit password.</p>
        <p style="margin: 24px 0;">
          <a href="${resetUrl}" style="background:#0f172a;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600;">
            Reset Password
          </a>
        </p>
        <p style="color:#64748b;font-size:13px;">This link expires in 1 hour. If you did not request a reset, you can safely ignore this email.</p>
      </div>
    `,
  };
}
