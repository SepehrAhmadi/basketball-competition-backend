import type { Request, Response, NextFunction } from "express";
import AppError from "../../utils/appError.ts";
import { messages } from "../../language/message.ts";
import {
  loadOrganizerMembership,
  parseOrganizerIdHeader,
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

      if (membership.organizer.status !== "ACTIVE") {
        return next(new AppError(403, messages.error.organizer.suspended));
      }

      if (membership.status !== "ACTIVE") {
        return next(
          new AppError(403, messages.error.organizer.memberSuspended),
        );
      }

      req.organizerContext = {
        organizerId: membership.organizer.id,
        memberId: membership.id,
        isOwner: membership.isOwner,
        organizer: membership.organizer,
        permissions: [],
      };

      return next();
    } catch (err) {
      return next(err);
    }
  };
}

// Temporary guard for F2.1; F2.2 replaces this on settings routes with
// verifyOrganizerPermission("organizer.settings.update").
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
