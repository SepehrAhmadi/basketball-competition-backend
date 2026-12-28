import type { Request, Response, NextFunction } from "express";
import AppError from "../../utils/appError.ts";
import { messages } from "../../language/message.ts";
import {
  loadPlatformAdminRecord,
  resolvePlatformRolesAndPermissions,
  type PlatformAdminContextLoader,
} from "../../authz/platform-admin-context.ts";

export function createResolvePlatformAdminContext(
  loader: PlatformAdminContextLoader = loadPlatformAdminRecord,
) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (req.userId == null) {
        return next(new AppError(401, "Unauthorized"));
      }

      const record = await loader(req.userId);
      if (!record) {
        return next(
          new AppError(403, messages.error.auth.notAuthorizedAdminPanel),
        );
      }

      if (record.user.status !== "ACTIVE") {
        return next(new AppError(403, messages.error.auth.accountNotActive));
      }

      if (record.status !== "ACTIVE") {
        return next(new AppError(403, messages.error.auth.accountNotActive));
      }

      const { roles, permissions } = resolvePlatformRolesAndPermissions(
        record.isSuperAdmin,
        record.roles,
      );

      req.platformAdminContext = {
        platformAdminId: record.id,
        userId: record.userId,
        isSuperAdmin: record.isSuperAdmin,
        roles,
        permissions,
      };

      return next();
    } catch (err) {
      return next(err);
    }
  };
}

export function requirePlatformSuperAdmin(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  if (!req.platformAdminContext) {
    return next(
      new AppError(403, messages.error.auth.notAuthorizedAdminPanel),
    );
  }
  if (!req.platformAdminContext.isSuperAdmin) {
    return next(new AppError(403, messages.error.auth.forbidden));
  }
  return next();
}

const resolvePlatformAdminContext = createResolvePlatformAdminContext();

export default resolvePlatformAdminContext;
