import { AppError } from "../../lib/errors.js";
import type { VerificationProvider } from "../../ports/verification.port.js";
import { DojahKycAdapter } from "./dojah.kyc.js";
import { InternationalKycAdapter } from "./international.kyc.js";

const adapters: VerificationProvider[] = [
  new DojahKycAdapter(),
  new InternationalKycAdapter(),
];

export function getVerificationProviderForCountry(countryCode: string): VerificationProvider {
  const code = countryCode.trim().toUpperCase();
  const matched = adapters.find((adapter) => adapter.supportedCountries.includes(code));
  if (!matched) {
    throw new AppError(
      400,
      "UNSUPPORTED_KYC_JURISDICTION",
      `Identity verification is not yet supported for country code "${code}".`
    );
  }
  return matched;
}

export function getVerificationProviderByName(providerName: string): VerificationProvider {
  const matched = adapters.find((adapter) => adapter.name === providerName.toLowerCase());
  if (!matched) {
    throw new AppError(404, "UNKNOWN_KYC_PROVIDER", `Unknown KYC provider "${providerName}".`);
  }
  return matched;
}
