import type { AdminLevel, Role } from "../../prisma/generated/prisma/enums.ts";
import type { Request } from "express";
import type { Actor } from "../../authz/actor.ts";
import type { OrganizerContext } from "../../authz/organizer-context.ts";
import type { PlatformAdminContext } from "../../authz/platform-admin-context.ts";

declare global {
  namespace Express {
    interface Request {
      userId?: number;
      roles?: Role[];
      adminLevel?: AdminLevel | null;
      permissions?: string[];
      sessionId?: number;
      actor?: Actor;
      organizerContext?: OrganizerContext;
      platformAdminContext?: PlatformAdminContext;
    }
  }
}

declare global {
  namespace Express {
    interface Request {
      validatedQuery?: unknown;
      validatedParams?: unknown;
      validatedBody?: unknown;
    }
  }
}
export {};
