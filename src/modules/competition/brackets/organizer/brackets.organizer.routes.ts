import { Router } from "express";
import validate from "../../../../middleware/validate.ts";
import verifyJWT from "../../../../middleware/auth/verifyJWT.middleware.ts";
import resolveOrganizerContext from "../../../../middleware/auth/resolveOrganizerContext.middleware.ts";
import verifyOrganizerPermission from "../../../../middleware/auth/verifyOrganizerPermission.middleware.ts";
import bracketsValidation from "../admin/brackets.admin.validation.ts";
import bracketsOrganizerController from "./brackets.organizer.controller.ts";

const router = Router({ mergeParams: true });

router.use(verifyJWT);
router.use(resolveOrganizerContext);

router.get(
  "/",
  verifyOrganizerPermission("brackets.view"),
  validate(bracketsValidation.editionIdParamSchema, "params"),
  bracketsOrganizerController.get,
);

router.get(
  "/preview",
  verifyOrganizerPermission("brackets.create"),
  validate(bracketsValidation.editionIdParamSchema, "params"),
  bracketsOrganizerController.preview,
);

router.post(
  "/",
  verifyOrganizerPermission("brackets.create"),
  validate(bracketsValidation.editionIdParamSchema, "params"),
  validate(bracketsValidation.createBracketSchema),
  bracketsOrganizerController.create,
);

router.patch(
  "/rounds/:roundNumber",
  verifyOrganizerPermission("brackets.update"),
  validate(bracketsValidation.roundNumberParamSchema, "params"),
  validate(bracketsValidation.updateRoundBestOfSchema),
  bracketsOrganizerController.updateRound,
);

router.post(
  "/swap",
  verifyOrganizerPermission("brackets.update"),
  validate(bracketsValidation.editionIdParamSchema, "params"),
  validate(bracketsValidation.swapBracketSlotsSchema),
  bracketsOrganizerController.swap,
);

router.patch(
  "/status",
  verifyOrganizerPermission("brackets.update"),
  validate(bracketsValidation.editionIdParamSchema, "params"),
  validate(bracketsValidation.updateBracketStatusSchema),
  bracketsOrganizerController.updateStatus,
);

router.delete(
  "/",
  verifyOrganizerPermission("brackets.delete"),
  validate(bracketsValidation.editionIdParamSchema, "params"),
  bracketsOrganizerController.remove,
);

export default router;
