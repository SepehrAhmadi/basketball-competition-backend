import { ConsoleSmsProvider } from "./providers/console.sms.provider.ts";
import { ExternalSmsProvider } from "./providers/external.sms.provider.ts";
import { FixedSmsProvider } from "./providers/fixed.sms.provider.ts";
import type { ISmsProvider, SmsProviderName } from "./sms.types.ts";

const DEFAULT_FIXED_CODE = "123456";

let singletonProvider: ISmsProvider | null = null;

export function getSmsProviderName(
  env: NodeJS.ProcessEnv = process.env,
): SmsProviderName {
  const raw = env.SMS_PROVIDER?.trim().toLowerCase();
  if (raw === "fixed" || raw === "sms" || raw === "console") {
    return raw;
  }
  return "console";
}

export function getFixedSmsCode(env: NodeJS.ProcessEnv = process.env): string {
  const raw = env.SMS_FIXED_CODE?.trim();
  return raw && /^\d{6}$/.test(raw) ? raw : DEFAULT_FIXED_CODE;
}

export function createSmsProvider(
  env: NodeJS.ProcessEnv = process.env,
): ISmsProvider {
  const providerName = getSmsProviderName(env);

  if (providerName === "fixed") {
    return new FixedSmsProvider();
  }

  if (providerName === "sms") {
    const apiUrl = env.SMS_API_URL?.trim();
    const apiKey = env.SMS_API_KEY?.trim();
    if (!apiUrl || !apiKey) {
      throw new Error(
        "SMS_API_URL and SMS_API_KEY are required when SMS_PROVIDER=sms",
      );
    }
    return new ExternalSmsProvider({
      apiUrl,
      apiKey,
      template: env.SMS_OTP_TEMPLATE?.trim() || undefined,
    });
  }

  return new ConsoleSmsProvider();
}

export function getSmsProvider(): ISmsProvider {
  if (!singletonProvider) {
    singletonProvider = createSmsProvider();
  }
  return singletonProvider;
}

export function setSmsProvider(provider: ISmsProvider | null): void {
  singletonProvider = provider;
}
