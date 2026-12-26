import { createModuleLogger } from "../../../logger/logger.ts";
import type {
  ISmsProvider,
  SendOtpSmsInput,
  SendSmsResult,
} from "../sms.types.ts";

const smsLogger = createModuleLogger("sms");

export class ConsoleSmsProvider implements ISmsProvider {
  readonly name = "console" as const;

  async sendOtp(input: SendOtpSmsInput): Promise<SendSmsResult> {
    smsLogger.info(
      {
        provider: this.name,
        phone: input.phone,
        purpose: input.purpose,
        code: input.code,
        expiresInSeconds: input.expiresInSeconds,
      },
      "OTP SMS dispatched (console provider)",
    );

    return {
      provider: this.name,
      messageId: `console-${Date.now()}`,
    };
  }
}
