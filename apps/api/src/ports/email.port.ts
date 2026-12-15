export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export interface SendEmailResult {
  provider: string;
  messageId: string;
}

/**
 * Provider-agnostic transactional email port (Brevo, Resend, or Console for local dev).
 */
export interface EmailProvider {
  readonly name: string;
  send(input: SendEmailInput): Promise<SendEmailResult>;
}
