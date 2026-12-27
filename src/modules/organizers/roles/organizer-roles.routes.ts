import { Router } from "express";
import verifyJWT from "../../../middleware/auth/verifyJWT.middleware.ts";
import resolveOrganizerContext from "../../../middleware/auth/resolveOrganizerContext.middleware.ts";
import verifyOrganizerPermission from "../../../middleware/auth/verifyOrganizerPermission.middleware.ts";
import validate from "../../../middleware/validate.ts";
import { writeActionLimiter } from "../../../middleware/rateLimit.middleware.ts";
import { idParamSchema } from "../../../shared/schemas.validation.ts";
import organizerRolesValidation from "./organizer-roles.validation.ts";
import organizerRolesController from "./organizer-roles.controller.ts";

const router = Router();

router.use(verifyJWT);
router.use(resolveOrganizerContext);

// Must be registered before "/:id" so Express doesn't match "permissions" as :id.
router.get(
  "/permissions",
  verifyOrganizerPermission("organizer.roles.view", "organizer.members.view"),
  organizerRolesController.getPermissionCatalog,
);

router.get(
  "/",
  verifyOrganizerPermission("organizer.roles.view", "organizer.members.view"),
  validate(organizerRolesValidation.listOrganizerRolesQuerySchema, "query"),
  organizerRolesController.list,
);

router.get(
  "/:id",
  verifyOrganizerPermission("organizer.roles.view"),
  validate(idParamSchema, "params"),
  organizerRolesController.getById,
);

router.post(
  "/",
  writeActionLimiter,
  verifyOrganizerPermission("organizer.roles.manage"),
  validate(organizerRolesValidation.createOrganizerRoleSchema),
  organizerRolesController.create,
);

router.put(
  "/:id",
  writeActionLimiter,
  verifyOrganizerPermission("organizer.roles.manage"),
  validate(idParamSchema, "params"),
  validate(organizerRolesValidation.updateOrganizerRoleSchema),
  organizerRolesController.update,
);

router.delete(
  "/:id",
  writeActionLimiter,
  verifyOrganizerPermission("organizer.roles.manage"),
  validate(idParamSchema, "params"),
  organizerRolesController.remove,
);

export default router;
