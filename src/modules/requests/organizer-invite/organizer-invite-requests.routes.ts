import { Router } from "express";
import verifyJWT from "../../../middleware/auth/verifyJWT.middleware.ts";
import verifyOrganizerPermission from "../../../middleware/auth/verifyOrganizerPermission.middleware.ts";
import validate from "../../../middleware/validate.ts";
import { writeActionLimiter } from "../../../middleware/rateLimit.middleware.ts";
import { idParamSchema } from "../../../shared/schemas.validation.ts";
import organizerInviteRequestsValidation from "./organizer-invite-requests.validation.ts";
import organizerInviteRequestsController from "./organizer-invite-requests.controller.ts";

// Mounted inside /api/v1/organizer/members/invites (inherits verifyJWT + resolveOrganizerContext)
export const organizerMemberInvitesRouter = Router();

organizerMemberInvitesRouter.get(
  "/",
  verifyOrganizerPermission("organizer.members.view"),
  validate(
    organizerInviteRequestsValidation.listOrganizerInvitesQuerySchema,
    "query",
  ),
  organizerInviteRequestsController.listForOrganizer,
);

organizerMemberInvitesRouter.post(
  "/",
  writeActionLimiter,
  verifyOrganizerPermission("organizer.members.manage"),
  validate(organizerInviteRequestsValidation.createOrganizerInviteSchema),
  organizerInviteRequestsController.create,
);

organizerMemberInvitesRouter.post(
  "/:id/cancel",
  writeActionLimiter,
  verifyOrganizerPermission("organizer.members.manage"),
  validate(idParamSchema, "params"),
  organizerInviteRequestsController.cancel,
);

// Mounted at /api/v1/organizer-invites (for the invited user to accept/reject)
export const userOrganizerInvitesRouter = Router();

userOrganizerInvitesRouter.use(verifyJWT);

userOrganizerInvitesRouter.post(
  "/:requestId/accept",
  writeActionLimiter,
  validate(
    organizerInviteRequestsValidation.inviteRequestIdParamSchema,
    "params",
  ),
  organizerInviteRequestsController.accept,
);

userOrganizerInvitesRouter.post(
  "/:requestId/reject",
  writeActionLimiter,
  validate(
    organizerInviteRequestsValidation.inviteRequestIdParamSchema,
    "params",
  ),
  validate(organizerInviteRequestsValidation.rejectOrganizerInviteSchema),
  organizerInviteRequestsController.reject,
);
