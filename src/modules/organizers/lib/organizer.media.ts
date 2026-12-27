import type { Request, Response, NextFunction } from "express";
import type { ZodType } from "zod";
import createUploader from "../../../middleware/upload/createUploader.ts";
import uploadConfig from "../../../config/upload.config.ts";
import AppError from "../../../utils/appError.ts";
import { messages } from "../../../language/message.ts";
import {
  removeFileIfExists,
  uploadUrlToPath,
} from "../../../utils/files.ts";
import getPublicFileUrl from "../../../utils/getFileUrl.ts";

export const ORGANIZER_MEDIA_URL_PREFIX = "/uploads/organizers/";

export interface UploadedOrganizerMedia {
  logoFile?: Express.Multer.File;
  bannerFile?: Express.Multer.File;
}

const rawOrganizerMediaUploader = createUploader({
  destination: "organizers",
  maxSizeMb: Math.max(
    uploadConfig.organizerLogo.maxSizeMb,
    uploadConfig.organizerBanner.maxSizeMb,
  ),
  allowedMimeTypes: uploadConfig.organizerLogo.allowedMimeTypes,
}).fields([
  { name: "logo", maxCount: 1 },
  { name: "banner", maxCount: 1 },
]);

export function extractUploadedOrganizerMedia(
  files: Request["files"],
): UploadedOrganizerMedia {
  if (!files || Array.isArray(files)) return {};
  return {
    logoFile: files.logo?.[0],
    bannerFile: files.banner?.[0],
  };
}

export function cleanupUploadedOrganizerMedia(
  media: UploadedOrganizerMedia,
): void {
  if (media.logoFile) removeFileIfExists(media.logoFile.path);
  if (media.bannerFile) removeFileIfExists(media.bannerFile.path);
}

export function organizerMediaUrlToPath(
  url: string | null | undefined,
): string | null {
  return uploadUrlToPath(url, ORGANIZER_MEDIA_URL_PREFIX, "organizers");
}

export function withPublicOrganizerMediaUrls<
  T extends { logoUrl: string | null; bannerUrl: string | null },
>(entity: T) {
  return {
    ...entity,
    logoUrl: getPublicFileUrl(entity.logoUrl, process.env.BASE_URL),
    bannerUrl: getPublicFileUrl(entity.bannerUrl, process.env.BASE_URL),
  };
}

const MAX_LOGO_BYTES = uploadConfig.organizerLogo.maxSizeMb * 1024 * 1024;
const MAX_BANNER_BYTES = uploadConfig.organizerBanner.maxSizeMb * 1024 * 1024;

export function uploadOrganizerMedia(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  rawOrganizerMediaUploader(req, res, (err: unknown) => {
    const media = extractUploadedOrganizerMedia(req.files);
    if (err) {
      cleanupUploadedOrganizerMedia(media);
      return next(err);
    }

    if (media.logoFile && media.logoFile.size > MAX_LOGO_BYTES) {
      cleanupUploadedOrganizerMedia(media);
      return next(new AppError(400, messages.error.upload.largeFile));
    }

    if (media.bannerFile && media.bannerFile.size > MAX_BANNER_BYTES) {
      cleanupUploadedOrganizerMedia(media);
      return next(new AppError(400, messages.error.upload.largeFile));
    }

    return next();
  });
}

export function validateOrganizerMultipartBody(schema: ZodType) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      cleanupUploadedOrganizerMedia(extractUploadedOrganizerMedia(req.files));
      const firstIssue = result.error.errors[0];
      return next(
        new AppError(
          400,
          `${firstIssue.path.join(".")}: ${firstIssue.message}`,
        ),
      );
    }
    req.validatedBody = result.data;
    return next();
  };
}
