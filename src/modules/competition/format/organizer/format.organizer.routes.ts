import { Router } from "express";
import validate from "../../../../middleware/validate.ts";
import verifyJWT from "../../../../middleware/auth/verifyJWT.middleware.ts";
import resolveOrganizerContext from "../../../../middleware/auth/resolveOrganizerContext.middleware.ts";
import verifyOrganizerPermission from "../../../../middleware/auth/verifyOrganizerPermission.middleware.ts";
import formatValidation from "../admin/format.admin.validation.ts";
import formatOrganizerController from "./format.organizer.controller.ts";

const router = Router({ mergeParams: true });

router.use(verifyJWT);
router.use(resolveOrganizerContext);

router.get(
  "/",
  verifyOrganizerPermission("leagues.view", "competition.view"),
  validate(formatValidation.editionIdParamSchema, "params"),
  formatOrganizerController.get,
);

router.put(
  "/",
  verifyOrganizerPermission("leagues.update"),
  validate(formatValidation.editionIdParamSchema, "params"),
  validate(formatValidation.updateFormatSchema),
  formatOrganizerController.update,
);

export default router;
