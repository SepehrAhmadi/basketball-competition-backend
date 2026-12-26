// Must run before any schema below calls .openapi() — this file is imported
// directly by route files, which can bypass server.ts (e.g. tests).
import "../../../swagger/zod-extend.ts";
import { z } from "zod";
import { messages } from "../../../language/message.ts";
import { toEnglishDigits } from "../../../utils/phone.util.ts";
import {
  emailSchema,
  jalaliBirthDate,
  phoneSchema,
  requiredNationalIdSchema,
} from "../user/user.validation.ts";

const selfRegisterRoles = ["PLAYER", "COACH", "REFEREE"] as const;

export const iranPhoneSchema = phoneSchema;

export const otpCodeSchema = z
  .string({ required_error: messages.error.auth.otpCodeInvalidFormat })
  .trim()
  .transform(toEnglishDigits)
  .refine((value) => /^\d{6}$/.test(value), messages.error.auth.otpCodeInvalidFormat);

export const otpPurposeSchema = z.enum([
  "REGISTER",
  "LOGIN",
  "ADMIN_LOGIN",
  "RESET_PASSWORD",
]);

export const verifyOtpPurposeSchema = z.enum(["REGISTER", "RESET_PASSWORD"]);

export const requestOtpSchema = z.object({
  phone: iranPhoneSchema.openapi({ example: "09121234567" }),
  purpose: otpPurposeSchema.openapi({ example: "LOGIN" }),
});

export const verifyOtpSchema = z.object({
  phone: iranPhoneSchema.openapi({ example: "09121234567" }),
  purpose: verifyOtpPurposeSchema.openapi({ example: "REGISTER" }),
  code: otpCodeSchema.openapi({ example: "123456" }),
});

export const loginWithOtpSchema = z.object({
  phone: iranPhoneSchema.openapi({ example: "09121234567" }),
  code: otpCodeSchema.openapi({ example: "123456" }),
});

export const resetPasswordSchema = z.object({
  otpVerificationToken: z
    .string({ required_error: messages.error.auth.otpVerificationTokenRequired })
    .trim()
    .min(1, messages.error.auth.otpVerificationTokenRequired),
  newPassword: z
    .string({ required_error: messages.error.auth.passwordRequired })
    .min(8, messages.error.auth.passwordMinLength)
    .openapi({ format: "password", example: "newSecret123" }),
});

export const registerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(1, messages.error.auth.fullNameRequired)
    .openapi({ example: "Ali Rezaei" }),
  phone: iranPhoneSchema.openapi({ example: "09121234567" }),
  email: emailSchema.openapi({ example: "ali@example.com" }),
  birthDate: jalaliBirthDate.openapi({ example: "1381/05/20" }),
  nationalId: requiredNationalIdSchema.openapi({ example: "0012345678" }),
  password: z
    .string()
    .min(8, messages.error.auth.passwordMinLength)
    .openapi({ format: "password", example: "secret123" }),
  roles: z
    .array(z.enum(selfRegisterRoles))
    .default([])
    .openapi({ example: ["PLAYER"] }),
  otpVerificationToken: z
    .string({ required_error: messages.error.auth.otpVerificationTokenRequired })
    .trim()
    .min(1, messages.error.auth.otpVerificationTokenRequired),
});

export const loginSchema = z.object({
  identifier: z
    .string()
    .min(1, messages.error.auth.identifierRequired)
    .openapi({ description: "Phone number or email", example: "09121234567" }),
  password: z
    .string()
    .min(1, messages.error.auth.passwordRequired)
    .openapi({ format: "password", example: "secret123" }),
});

export const sessionIdParamSchema = z.object({
  sessionId: z.coerce.number().int().positive().openapi({ example: 1 }),
});

export default {
  registerSchema,
  loginSchema,
  requestOtpSchema,
  verifyOtpSchema,
  loginWithOtpSchema,
  resetPasswordSchema,
  sessionIdParamSchema,
};
