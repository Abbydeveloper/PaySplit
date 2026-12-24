import { Router } from "express";
import { z } from "zod";
import { getEmailProvider } from "../adapters/email/index.js";
import { getEnv } from "../config/env.js";
import { AppError } from "../lib/errors.js";
import { logger } from "../lib/logger.js";
import { authRateLimiter } from "../middleware/auth.middleware.js";

const contactSchema = z.object({
  name: z.string().trim().min(2, "Please enter your name.").max(120),
  email: z.string().trim().email("Please enter a valid email address.").max(200),
  message: z.string().trim().min(5, "Please enter a brief message.").max(2000),
});

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export const contactRouter = Router();

contactRouter.post("/", authRateLimiter, async (req, res) => {
  const input = contactSchema.parse(req.body);
  const env = getEnv();
  const recipient = env.CONTACT_TO_EMAIL || env.EMAIL_FROM_ADDRESS;

  const subject = `PaySplit Contact Enquiry from ${input.name}`;
  const text = `New PaySplit enquiry\n\nName: ${input.name}\nEmail: ${input.email}\n\nMessage:\n${input.message}`;
  const html = `
    <div style="font-family: Arial, sans-serif; color: #111827; max-width: 600px;">
      <h2 style="margin-bottom: 12px;">New PaySplit Enquiry</h2>
      <p><strong>Name:</strong> ${escapeHtml(input.name)}</p>
      <p><strong>Reply-to Email:</strong> ${escapeHtml(input.email)}</p>
      <hr style="border: 0; border-top: 1px solid #e5e7eb; margin: 16px 0;" />
      <p style="white-space: pre-wrap;">${escapeHtml(input.message)}</p>
    </div>
  `;

  try {
    await getEmailProvider().send({
      to: recipient,
      subject,
      text,
      html,
    });
  } catch (err) {
    logger.error({ err }, "Failed to deliver contact enquiry email");
    throw new AppError(
      502,
      "EMAIL_SERVICE_UNAVAILABLE",
      "Unable to send your message right now. Please try again shortly."
    );
  }

  res.status(200).json({ sent: true });
});
