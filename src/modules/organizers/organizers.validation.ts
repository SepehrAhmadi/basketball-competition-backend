// Must run before any schema below calls .openapi() — this file is imported
// directly by route files, which can bypass server.ts (e.g. tests).
import "../../swagger/zod-extend.ts";
import { z } from "zod";
import { messages } from "../../language/message.ts";
import { normalizePersianText } from "../../utils/persian.util.ts";
import {
  isValidWebsiteUrl,
  normalizeOrganizerSlug,
  validateOrganizerSlug,
} from "./lib/organizer.rules.ts";

export const organizerTypeSchema = z.enum(
  ["FEDERATION", "REGIONAL_BOARD", "CLUB_ACADEMY", "INDEPENDENT"],
  {
    errorMap: () => ({ message: messages.error.organizer.typeRequired }),
  },
);

export const organizerEntityKindSchema = z.enum(["LEGAL_ENTITY", "INDIVIDUAL"]);

// Multipart text fields arrive as strings ("true"/"false"); never use Boolean("false").
const multipartBooleanField = z
  .preprocess((value) => {
    if (value === undefined) return undefined;
    if (typeof value === "boolean") return value;
    if (value === "true") return true;
    if (value === "false") return false;
    return value;
  }, z.boolean())
  .optional();

const optionalClearableEmail = z
  .preprocess((value) => {
    if (value === undefined) return undefined;
    if (typeof value === "string") return value.trim();
    return value;
  }, z.union([z.literal(""), z.string().email(messages.error.auth.invalidEmail).max(191)]))
  .optional();

const optionalClearableWebsite = z
  .preprocess((value) => {
    if (value === undefined) return undefined;
    if (typeof value === "string") return value.trim();
    return value;
  }, z.string().max(255))
  .superRefine((value, ctx) => {
    if (value === undefined || value === "") return;
    if (!isValidWebsiteUrl(value)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: messages.error.organizer.invalidWebsite,
      });
    }
  })
  .optional();

const slugField = z
  .preprocess(
    (value) => (typeof value === "string" ? normalizeOrganizerSlug(value) : value),
    z.string({ required_error: messages.error.organizer.slugRequired }).min(1, messages.error.organizer.slugRequired),
  )
  .superRefine((value, ctx) => {
    const result = validateOrganizerSlug(value);
    if (!result.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          result.reason === "RESERVED"
            ? messages.error.organizer.slugReserved
            : messages.error.organizer.slugInvalid,
      });
    }
  })
  .openapi({ example: "tehran-basketball" });

const baseOrganizerFields = z.object({
  name: z
    .string({ required_error: messages.error.organizer.nameRequired })
    .transform((v) => normalizePersianText(v))
    .pipe(
      z
        .string()
        .min(2, messages.error.organizer.nameRequired)
        .max(191),
    )
    .openapi({ example: "هیئت بسکتبال استان تهران" }),
  slug: slugField,
  organizerType: organizerTypeSchema.openapi({ example: "REGIONAL_BOARD" }),
  // Deliberately no .default() here so .partial() on update never resets entityKind.
  entityKind: organizerEntityKindSchema.openapi({ example: "LEGAL_ENTITY" }),
  description: z.string().max(5000).optional(),
  province: z.string().max(100).optional(),
  city: z.string().max(100).optional(),
  phone: z.string().max(30).optional(),
  email: optionalClearableEmail,
  website: optionalClearableWebsite,
  removeLogo: multipartBooleanField.openapi({
    example: false,
    description:
      'Set to "true" to remove the existing logo when no new logo file is provided. A newly uploaded logo takes precedence.',
  }),
  removeBanner: multipartBooleanField.openapi({
    example: false,
    description:
      'Set to "true" to remove the existing banner when no new banner file is provided. A newly uploaded banner takes precedence.',
  }),
});

export const createOrganizerSchema = baseOrganizerFields.extend({
  entityKind: organizerEntityKindSchema
    .default("LEGAL_ENTITY")
    .openapi({ example: "LEGAL_ENTITY" }),
});

export const updateOrganizerProfileSchema = baseOrganizerFields.partial();

export const checkSlugQuerySchema = z.object({
  slug: z
    .string({ required_error: messages.error.organizer.slugRequired })
    .trim()
    .min(1, messages.error.organizer.slugRequired)
    .max(100)
    .openapi({ example: "tehran-basketball" }),
});

export default {
  createOrganizerSchema,
  updateOrganizerProfileSchema,
  checkSlugQuerySchema,
};
