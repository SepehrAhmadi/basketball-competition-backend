import type { Request, Response, NextFunction } from "express";
import AppError from "../../utils/appError.ts";
import { messages } from "../../language/message.ts";
import {
  expandOrganizerPermissions,
  type OrganizerPermission,
} from "../../shared/permissions/organizer.permissions.ts";

// Pure Multi-Role RBAC guard for /api/v1/organizer/* routes.
// Must run after verifyJWT + resolveOrganizerContext.
// Passing multiple permissions means "any of them is enough".
const verifyOrganizerPermission = (
  ...permissions: [OrganizerPermission, ...OrganizerPermission[]]
) => {
  return (req: Request, _res: Response, next: NextFunction) => {
    const ctx = req.organizerContext;
    if (!ctx) {
      return next(new AppError(403, messages.error.organizer.notMember));
    }
    if (ctx.isOwner) {
      return next();
    }

    const granted = new Set<string>(
      expandOrganizerPermissions(ctx.permissions),
    );
    if (!permissions.some((p) => granted.has(p))) {
      return next(
        new AppError(
          403,
          `Missing organizer permission: ${permissions.join(" | ")}`,
        ),
      );
    }
    return next();
  };
};

export default verifyOrganizerPermission;
