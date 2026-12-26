export type SmsOtpPurpose =
  | "REGISTER"
  | "LOGIN"
  | "ADMIN_LOGIN"
  | "RESET_PASSWORD";

export type SmsProviderName = "console" | "fixed" | "sms";

export interface SendOtpSmsInput {
  phone: string;
  code: string;
  purpose: SmsOtpPurpose;
  expiresInSeconds: number;
}

export interface SendSmsResult {
  provider: SmsProviderName;
  messageId?: string;
}

export interface ISmsProvider {
  readonly name: SmsProviderName;
  sendOtp(input: SendOtpSmsInput): Promise<SendSmsResult>;
}
