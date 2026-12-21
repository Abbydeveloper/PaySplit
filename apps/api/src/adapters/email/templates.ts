export function buildVerificationEmail(firstName: string, verifyUrl: string, code?: string) {
  const codeLine = code ? `Your 6-digit verification code is: ${code}\n\n` : "";
  const codeBlock = code
    ? `
        <div style="margin: 24px 0; padding: 16px 20px; background: #f4f8fb; border: 1px solid #d7e8f7; border-radius: 10px; text-align: center;">
          <div style="font-size: 12px; color: #5f5f5f; text-transform: uppercase; letter-spacing: 0.08em;">Verification Code</div>
          <div style="margin-top: 6px; font-size: 28px; font-weight: 700; letter-spacing: 0.25em; color: #111827;">${code}</div>
        </div>
      `
    : "";

  return {
    subject: code
      ? `${code} is your PaySplit verification code`
      : "Verify your PaySplit email address",
    text: `Hi ${firstName},\n\n${codeLine}You can also verify your PaySplit email address by opening this link: ${verifyUrl} (expires in 24 hours).`,
    html: `
      <div style="font-family: sans-serif; max-width: 560px; margin: 0 auto;">
        <h2>Welcome to PaySplit, ${firstName}</h2>
        <p>Please verify your email address to unlock your dashboard and continue onboarding.</p>
        ${codeBlock}
        <p style="margin: 24px 0;">
          <a href="${verifyUrl}" style="background:#33A7F5;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600;">
            Verify Email Address
          </a>
        </p>
        <p style="color:#64748b;font-size:13px;">This code expires in 24 hours. If you did not sign up for PaySplit, you can ignore this email.</p>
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
          <a href="${resetUrl}" style="background:#33A7F5;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600;">
            Reset Password
          </a>
        </p>
        <p style="color:#64748b;font-size:13px;">This link expires in 1 hour. If you did not request a reset, you can safely ignore this email.</p>
      </div>
    `,
  };
}
