import { Router } from "express";
import verifyJWT from "../../../middleware/auth/verifyJWT.middleware.ts";
import resolveOrganizerContext, {
  requireOrganizerOwner,
} from "../../../middleware/auth/resolveOrganizerContext.middleware.ts";
import verifyOrganizerPermission from "../../../middleware/auth/verifyOrganizerPermission.middleware.ts";
import validate from "../../../middleware/validate.ts";
import { writeActionLimiter } from "../../../middleware/rateLimit.middleware.ts";
import { idParamSchema } from "../../../shared/schemas.validation.ts";
import { organizerMemberInvitesRouter } from "../../requests/organizer-invite/organizer-invite-requests.routes.ts";
import organizerMembersValidation from "./organizer-members.validation.ts";
import organizerMembersController from "./organizer-members.controller.ts";

const router = Router();

router.use(verifyJWT);
router.use(resolveOrganizerContext);

// Static sub-routes MUST come before "/:id"
router.use("/invites", organizerMemberInvitesRouter);

router.post("/leave", writeActionLimiter, organizerMembersController.leave);

router.get(
  "/",
  verifyOrganizerPermission("organizer.members.view"),
  validate(organizerMembersValidation.listOrganizerMembersQuerySchema, "query"),
  organizerMembersController.list,
);

router.get(
  "/:id",
  verifyOrganizerPermission("organizer.members.view"),
  validate(idParamSchema, "params"),
  organizerMembersController.getById,
);

router.put(
  "/:id/roles",
  writeActionLimiter,
  verifyOrganizerPermission("organizer.members.manage"),
  validate(idParamSchema, "params"),
  validate(organizerMembersValidation.replaceMemberRolesSchema),
  organizerMembersController.replaceRoles,
);

router.patch(
  "/:id/status",
  writeActionLimiter,
  verifyOrganizerPermission("organizer.members.manage"),
  validate(idParamSchema, "params"),
  validate(organizerMembersValidation.updateMemberStatusSchema),
  organizerMembersController.updateStatus,
);

router.delete(
  "/:id",
  writeActionLimiter,
  verifyOrganizerPermission("organizer.members.manage"),
  validate(idParamSchema, "params"),
  organizerMembersController.remove,
);

router.post(
  "/:id/transfer-ownership",
  writeActionLimiter,
  requireOrganizerOwner,
  validate(idParamSchema, "params"),
  validate(organizerMembersValidation.transferOwnershipSchema),
  organizerMembersController.transferOwnership,
);

export default router;
