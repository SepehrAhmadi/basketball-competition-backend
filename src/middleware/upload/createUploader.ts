// src/middleware/upload/createUploader.ts
import type { Request, Response, NextFunction, RequestHandler } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { fileURLToPath } from "url";
import AppError from "../../utils/appError.ts";
import { messages } from "../../language/message.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// resolves to src/uploads — independent of process.cwd()
const UPLOADS_ROOT = path.join(__dirname, "..", "..", "uploads");

const MIME_TO_EXT: Readonly<Record<string, string>> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
};

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_MAGIC = Buffer.from([0xff, 0xd8, 0xff]);
const RIFF_MAGIC = Buffer.from("RIFF", "ascii");
const WEBP_MAGIC = Buffer.from("WEBP", "ascii");

export function validateImageMagicBytes(
  filePath: string,
  mimeType: string,
): boolean {
  let fd: number | null = null;
  try {
    const header = Buffer.alloc(12);
    fd = fs.openSync(filePath, "r");
    const bytesRead = fs.readSync(fd, header, 0, 12, 0);

    if (mimeType === "image/png") {
      return bytesRead >= 8 && header.subarray(0, 8).equals(PNG_MAGIC);
    }
    if (mimeType === "image/jpeg") {
      return bytesRead >= 3 && header.subarray(0, 3).equals(JPEG_MAGIC);
    }
    if (mimeType === "image/webp") {
      return (
        bytesRead >= 12 &&
        header.subarray(0, 4).equals(RIFF_MAGIC) &&
        header.subarray(8, 12).equals(WEBP_MAGIC)
      );
    }
    return false;
  } catch {
    return false;
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore close errors
      }
    }
  }
}

function collectRequestFiles(req: Request): Express.Multer.File[] {
  const result: Express.Multer.File[] = [];
  if (req.file) {
    result.push(req.file);
  }
  if (req.files) {
    if (Array.isArray(req.files)) {
      result.push(...req.files);
    } else {
      for (const list of Object.values(req.files)) {
        if (Array.isArray(list)) {
          result.push(...list);
        }
      }
    }
  }
  return result;
}

function safeUnlink(filePath: string): void {
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // ignore cleanup errors
  }
}

export function verifyUploadedImagesMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  const files = collectRequestFiles(req);
  for (const file of files) {
    if (!validateImageMagicBytes(file.path, file.mimetype)) {
      for (const f of files) {
        safeUnlink(f.path);
      }
      return next(new AppError(400, messages.error.upload.invalidFileType));
    }
  }
  return next();
}

function wrapMulterHandler(handler: RequestHandler): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    handler(req, res, (err: unknown) => {
      if (err) {
        for (const f of collectRequestFiles(req)) {
          safeUnlink(f.path);
        }
        return next(err);
      }
      return verifyUploadedImagesMiddleware(req, res, next);
    });
  };
}

interface UploaderOptions {
  destination: string; // subfolder under src/uploads/, e.g. "avatars", "gallery"
  maxSizeMb?: number;
  allowedMimeTypes?: string[];
}

function createUploader({
  destination,
  maxSizeMb = 2,
  allowedMimeTypes = ["image/png", "image/jpeg"],
}: UploaderOptions) {
  const destinationDir = path.join(UPLOADS_ROOT, destination);

  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      fs.mkdirSync(destinationDir, { recursive: true }); // auto-create if missing
      cb(null, destinationDir);
    },
    filename: (req, file, cb) => {
      const ext = MIME_TO_EXT[file.mimetype];
      if (!ext) {
        return cb(new AppError(400, messages.error.upload.invalidFileType), "");
      }
      const uniqueName = `${Date.now()}-${crypto.randomUUID()}${ext}`;
      cb(null, uniqueName);
    },
  });

  const instance = multer({
    storage,
    limits: { fileSize: maxSizeMb * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
      if (allowedMimeTypes.includes(file.mimetype) && MIME_TO_EXT[file.mimetype]) {
        return cb(null, true);
      }
      cb(
        new AppError(
          400,
          `${messages.error.upload.invalidFileType} (${allowedMimeTypes.join(", ")})`,
        ),
      );
    },
  });

  return {
    single: (fieldName: string) => wrapMulterHandler(instance.single(fieldName)),
    array: (fieldName: string, maxCount?: number) =>
      wrapMulterHandler(instance.array(fieldName, maxCount)),
    fields: (fields: readonly multer.Field[]) =>
      wrapMulterHandler(instance.fields(fields)),
    any: () => wrapMulterHandler(instance.any()),
    none: () => instance.none(),
  };
}

export default createUploader;
