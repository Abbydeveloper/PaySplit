import { getEnv } from "../../config/env.js";
import type { EmailProvider } from "../../ports/email.port.js";
import { BrevoEmailAdapter } from "./brevo.email.js";
import { ConsoleEmailAdapter } from "./console.email.js";
import { ResendEmailAdapter } from "./resend.email.js";

let cachedProvider: EmailProvider | null = null;

export function getEmailProvider(): EmailProvider {
  if (cachedProvider) {
    return cachedProvider;
  }

  const provider = getEnv().EMAIL_PROVIDER;
  switch (provider) {
    case "brevo":
      cachedProvider = new BrevoEmailAdapter();
      break;
    case "resend":
      cachedProvider = new ResendEmailAdapter();
      break;
    default:
      cachedProvider = new ConsoleEmailAdapter();
      break;
  }
  return cachedProvider;
}
