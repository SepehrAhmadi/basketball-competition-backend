import { Router } from "express";
import validate from "../../../../middleware/validate.ts";
import verifyJWT from "../../../../middleware/auth/verifyJWT.middleware.ts";
import resolveOrganizerContext from "../../../../middleware/auth/resolveOrganizerContext.middleware.ts";
import verifyOrganizerPermission from "../../../../middleware/auth/verifyOrganizerPermission.middleware.ts";
import groupsValidation from "../admin/groups.admin.validation.ts";
import groupsOrganizerController from "./groups.organizer.controller.ts";

const router = Router({ mergeParams: true });

router.use(verifyJWT);
router.use(resolveOrganizerContext);

router.get(
  "/",
  verifyOrganizerPermission("groups.view"),
  validate(groupsValidation.editionIdParamSchema, "params"),
  groupsOrganizerController.list,
);

router.get(
  "/unassigned-teams",
  verifyOrganizerPermission("groups.view"),
  validate(groupsValidation.editionIdParamSchema, "params"),
  validate(groupsValidation.unassignedTeamsQuerySchema, "query"),
  groupsOrganizerController.listUnassigned,
);

router.post(
  "/",
  verifyOrganizerPermission("groups.create"),
  validate(groupsValidation.createGroupSchema),
  validate(groupsValidation.editionIdParamSchema, "params"),
  groupsOrganizerController.create,
);

router.put(
  "/:groupId",
  verifyOrganizerPermission("groups.update"),
  validate(groupsValidation.groupParamSchema, "params"),
  validate(groupsValidation.updateGroupSchema),
  groupsOrganizerController.update,
);

router.delete(
  "/:groupId",
  verifyOrganizerPermission("groups.delete"),
  validate(groupsValidation.groupParamSchema, "params"),
  groupsOrganizerController.remove,
);

router.put(
  "/:groupId/teams/:leagueTeamId",
  verifyOrganizerPermission("groups.update"),
  validate(groupsValidation.groupTeamParamSchema, "params"),
  groupsOrganizerController.assign,
);

router.delete(
  "/:groupId/teams/:leagueTeamId",
  verifyOrganizerPermission("groups.update"),
  validate(groupsValidation.groupTeamParamSchema, "params"),
  groupsOrganizerController.unassign,
);

export default router;
