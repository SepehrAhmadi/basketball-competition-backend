import { messages } from "../../../language/message.ts";
import { createModuleLogger } from "../../../logger/logger.ts";
import AppError from "../../../utils/appError.ts";
import type {
  ISmsProvider,
  SendOtpSmsInput,
  SendSmsResult,
} from "../sms.types.ts";

const smsLogger = createModuleLogger("sms");
const REQUEST_TIMEOUT_MS = 10_000;

export interface ExternalSmsProviderOptions {
  apiUrl: string;
  apiKey: string;
  template?: string;
}

export class ExternalSmsProvider implements ISmsProvider {
  readonly name = "sms" as const;
  private readonly apiUrl: string;
  private readonly apiKey: string;
  private readonly template?: string;

  constructor(options: ExternalSmsProviderOptions) {
    this.apiUrl = options.apiUrl;
    this.apiKey = options.apiKey;
    this.template = options.template;
  }

  async sendOtp(input: SendOtpSmsInput): Promise<SendSmsResult> {
    try {
      const response = await fetch(this.apiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          phone: input.phone,
          code: input.code,
          purpose: input.purpose,
          template: this.template,
          expiresInSeconds: input.expiresInSeconds,
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (!response.ok) {
        const bodyText = await response.text().catch(() => "");
        smsLogger.error(
          {
            provider: this.name,
            phone: input.phone,
            purpose: input.purpose,
            status: response.status,
            responseBody: bodyText.slice(0, 500),
          },
          "External SMS provider rejected OTP request",
        );
        throw new AppError(503, messages.error.auth.smsDeliveryFailed);
      }

      const data = (await response.json().catch(() => null)) as {
        messageId?: string;
        id?: string;
      } | null;

      return {
        provider: this.name,
        messageId: data?.messageId ?? data?.id,
      };
    } catch (err) {
      if (err instanceof AppError) {
        throw err;
      }
      smsLogger.error(
        {
          provider: this.name,
          phone: input.phone,
          purpose: input.purpose,
          err,
        },
        "Failed to dispatch OTP via external SMS provider",
      );
      throw new AppError(503, messages.error.auth.smsDeliveryFailed);
    }
  }
}
