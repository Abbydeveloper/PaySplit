import { getEnv } from "../../config/env.js";
import type { EmailProvider, SendEmailInput, SendEmailResult } from "../../ports/email.port.js";

export class BrevoEmailAdapter implements EmailProvider {
  readonly name = "brevo";

  async send(input: SendEmailInput): Promise<SendEmailResult> {
    const env = getEnv();
    if (!env.BREVO_API_KEY) {
      throw new Error("BREVO_API_KEY is not configured");
    }

    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": env.BREVO_API_KEY,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        sender: {
          name: env.EMAIL_FROM_NAME,
          email: env.EMAIL_FROM_ADDRESS,
        },
        to: [{ email: input.to }],
        subject: input.subject,
        htmlContent: input.html,
        textContent: input.text,
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Brevo email failed (${res.status}): ${body}`);
    }

    const data = (await res.json()) as { messageId?: string };
    return {
      provider: this.name,
      messageId: data.messageId ?? "brevo-accepted",
    };
  }
}
