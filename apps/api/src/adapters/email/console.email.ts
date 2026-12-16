import crypto from "node:crypto";
import { logger } from "../../lib/logger.js";
import type { EmailProvider, SendEmailInput, SendEmailResult } from "../../ports/email.port.js";

export class ConsoleEmailAdapter implements EmailProvider {
  readonly name = "console";

  async send(input: SendEmailInput): Promise<SendEmailResult> {
    const messageId = `console-${crypto.randomUUID()}`;
    logger.info(
      { provider: this.name, messageId, to: input.to, subject: input.subject, text: input.text },
      "Transactional email logged (console adapter)"
    );
    return { provider: this.name, messageId };
  }
}
