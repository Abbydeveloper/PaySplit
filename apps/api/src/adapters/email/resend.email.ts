import { getEnv } from "../../config/env.js";
import type { EmailProvider, SendEmailInput, SendEmailResult } from "../../ports/email.port.js";

export class ResendEmailAdapter implements EmailProvider {
  readonly name = "resend";

  async send(input: SendEmailInput): Promise<SendEmailResult> {
    const env = getEnv();
    if (!env.RESEND_API_KEY) {
      throw new Error("RESEND_API_KEY is not configured");
    }

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: `${env.EMAIL_FROM_NAME} <${env.EMAIL_FROM_ADDRESS}>`,
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Resend email failed (${res.status}): ${body}`);
    }

    const data = (await res.json()) as { id?: string };
    return {
      provider: this.name,
      messageId: data.id ?? "resend-accepted",
    };
  }
}
