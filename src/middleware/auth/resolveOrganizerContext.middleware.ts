import type { Request, Response, NextFunction } from "express";
import AppError from "../../utils/appError.ts";
import { messages } from "../../language/message.ts";
import {
  loadOrganizerMembership,
  parseOrganizerIdHeader,
  resolveMemberRolesAndPermissions,
  type OrganizerContextLoader,
} from "../../authz/organizer-context.ts";

export function createResolveOrganizerContext(
  loader: OrganizerContextLoader = loadOrganizerMembership,
) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (req.userId == null) {
        return next(new AppError(401, "Unauthorized"));
      }

      const rawHeader = req.header("X-Organizer-Id");
      if (!rawHeader || !rawHeader.trim()) {
        return next(new AppError(400, messages.error.organizer.headerRequired));
      }

      const organizerId = parseOrganizerIdHeader(rawHeader);
      if (organizerId === null) {
        return next(new AppError(400, messages.error.organizer.invalidHeader));
      }

      const membership = await loader(organizerId, req.userId);
      // Always 403 (never 404) when missing so callers cannot enumerate organizer IDs.
      if (!membership) {
        return next(new AppError(403, messages.error.organizer.notMember));
      }

      if (membership.user.status !== "ACTIVE") {
        return next(new AppError(403, messages.error.auth.accountNotActive));
      }

      if (membership.organizer.status !== "ACTIVE") {
        return next(new AppError(403, messages.error.organizer.suspended));
      }

      if (membership.status !== "ACTIVE") {
        return next(
          new AppError(403, messages.error.organizer.memberSuspended),
        );
      }

      const { roles, permissions } = resolveMemberRolesAndPermissions(
        membership.isOwner,
        membership.roles,
      );

      req.organizerContext = {
        organizerId: membership.organizer.id,
        memberId: membership.id,
        memberCreatedAt: membership.createdAt ?? new Date(0),
        isOwner: membership.isOwner,
        organizer: membership.organizer,
        roles,
        permissions,
      };

      return next();
    } catch (err) {
      return next(err);
    }
  };
}

// Guard reserved for strictly OWNER-only actions (such as transferring ownership).
export function requireOrganizerOwner(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  if (!req.organizerContext) {
    return next(new AppError(403, messages.error.organizer.notMember));
  }
  if (!req.organizerContext.isOwner) {
    return next(new AppError(403, messages.error.organizer.ownerRequired));
  }
  return next();
}

const resolveOrganizerContext = createResolveOrganizerContext();

export default resolveOrganizerContext;
