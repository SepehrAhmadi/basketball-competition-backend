import type { Request, Response, NextFunction } from "express";
import AppError from "../../utils/appError.ts";
import { messages } from "../../language/message.ts";
import {
  expandPlatformPermissions,
  type PlatformPermission,
} from "../../shared/permissions/platform.permissions.ts";

// Pure Multi-Role RBAC guard for /api/v1/ops/* routes.
// Must run after verifyJWT + resolvePlatformAdminContext.
// Passing multiple permissions means "any of them is enough".
const verifyPlatformPermission = (
  ...permissions: [PlatformPermission, ...PlatformPermission[]]
) => {
  return (req: Request, _res: Response, next: NextFunction) => {
    const ctx = req.platformAdminContext;
    if (!ctx) {
      return next(
        new AppError(403, messages.error.auth.notAuthorizedAdminPanel),
      );
    }
    if (ctx.isSuperAdmin) {
      return next();
    }

    const granted = new Set<string>(expandPlatformPermissions(ctx.permissions));
    if (!permissions.some((p) => granted.has(p))) {
      return next(
        new AppError(
          403,
          `Missing platform permission: ${permissions.join(" | ")}`,
        ),
      );
    }
    return next();
  };
};

export default verifyPlatformPermission;
