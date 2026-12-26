// Must run before any schema below calls .openapi() — this file is imported
// directly by route files, which can bypass server.ts (e.g. tests).
import "../../../swagger/zod-extend.ts";
import { z } from "zod";
import { messages } from "../../../language/message.ts";
import { paginationQuerySchema } from "../../../shared/schemas.validation.ts";
import { jalaliToGregorian } from "../../../utils/date.util.ts";
import {
  isValidIranPhone,
  normalizeIranPhone,
} from "../../../utils/phone.util.ts";

// Empty string from the client is treated as null (not set / clear).
const emptyToNull = (value: unknown) => (value === "" ? null : value);

export const jalaliBirthDate = z.preprocess(
  emptyToNull,
  z
    .string()
    .nullable()
    .optional()
    .refine(
      (value) =>
        value == null ||
        (() => {
          try {
            jalaliToGregorian(value);
            return true;
          } catch {
            return false;
          }
        })(),
      "Birth date must be a valid Jalali date in YYYY/MM/DD format.",
    ),
);

export const phoneSchema = z
  .string({ required_error: messages.error.auth.phoneRequired })
  .trim()
  .min(1, messages.error.auth.phoneRequired)
  .transform(normalizeIranPhone)
  .refine(isValidIranPhone, messages.error.auth.phoneInvalid);

export const emailSchema = z
  .string()
  .trim()
  .email(messages.error.auth.invalidEmail);

export const requiredNationalIdSchema = z
  .string({ required_error: messages.error.auth.nationalIdRequired })
  .trim()
  .regex(/^\d{10}$/, messages.error.auth.nationalIdInvalid);

export const allRoles = ["COACH", "PLAYER", "REFEREE"] as const;

export const roleSchema = z.enum(allRoles).openapi({ example: "PLAYER" });

export const updateProfileSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(1, messages.error.auth.fullNameRequired)
      .openapi({ example: "Ali Rezaei" }),
    phone: phoneSchema.openapi({ example: "09121234567" }),
    email: emailSchema.openapi({ example: "ali@example.com" }),
    birthDate: jalaliBirthDate.openapi({ example: "1381/05/20" }),
    nationalId: requiredNationalIdSchema.openapi({ example: "0012345678" }),
    roles: z
      .array(roleSchema)
      .optional()
      .openapi({ example: ["PLAYER"] }),
  })
  .partial()
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, messages.error.auth.passwordRequired)
      .openapi({ format: "password", example: "oldPassword123" }),
    newPassword: z
      .string()
      .min(8, messages.error.auth.passwordMinLength)
      .openapi({ format: "password", example: "newPassword123" }),
  })
  .strict();

export const searchUsersQuerySchema = paginationQuerySchema.extend({
  role: z.enum(["COACH", "PLAYER", "REFEREE"]).optional(),
  query: z.string().optional(),
  ageCategoryId: z.coerce.number().int().positive().optional(),
  seasonId: z.coerce.number().int().positive().optional(),
  onlyEligible: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});

export const myGamesQuerySchema = paginationQuerySchema.extend({
  seasonId: z.coerce.number().int().positive().optional(),
  ageCategoryId: z.coerce.number().int().positive().optional(),
  seriesId: z.coerce.number().int().positive().optional(),
  editionId: z.coerce.number().int().positive().optional(),
});

export type MyGamesQuery = z.infer<typeof myGamesQuerySchema>;

export default {
  updateProfileSchema,
  changePasswordSchema,
  searchUsersQuerySchema,
  myGamesQuerySchema,
};
