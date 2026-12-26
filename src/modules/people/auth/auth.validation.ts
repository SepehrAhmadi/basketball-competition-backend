// Must run before any schema below calls .openapi() — this file is imported
// directly by route files, which can bypass server.ts (e.g. tests).
import "../../../swagger/zod-extend.ts";
import { z } from "zod";
import { messages } from "../../../language/message.ts";
import {
  emailSchema,
  jalaliBirthDate,
  phoneSchema,
  requiredNationalIdSchema,
} from "../user/user.validation.ts";

const selfRegisterRoles = ["PLAYER", "COACH", "REFEREE"] as const;

export const registerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(1, messages.error.auth.fullNameRequired)
    .openapi({ example: "Ali Rezaei" }),
  phone: phoneSchema.openapi({ example: "09121234567" }),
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

export default { registerSchema, loginSchema, sessionIdParamSchema };
