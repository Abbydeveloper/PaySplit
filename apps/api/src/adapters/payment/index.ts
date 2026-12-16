import { getEnv } from "../../config/env.js";
import type { PaymentProvider } from "../../ports/payment.port.js";
import { MonnifyPaymentAdapter } from "./monnify.payment.js";

let cachedProvider: PaymentProvider | null = null;

export function getPaymentProvider(): PaymentProvider {
  if (!cachedProvider) {
    const env = getEnv();
    switch (env.PAYMENT_PROVIDER) {
      case "monnify":
      default:
        cachedProvider = new MonnifyPaymentAdapter();
        break;
    }
  }
  return cachedProvider;
}
