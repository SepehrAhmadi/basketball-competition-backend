import { Router } from "express";
import validate from "../../../../middleware/validate.ts";
import verifyJWT from "../../../../middleware/auth/verifyJWT.middleware.ts";
import verifyAdminLevel from "../../../../middleware/auth/verifyAdminLevel.middleware.ts";
import verifyPermission from "../../../../middleware/auth/verifyPermission.middleware.ts";
import bracketsAdminValidation from "./brackets.admin.validation.ts";
import bracketsAdminController from "./brackets.admin.controller.ts";

const router = Router({ mergeParams: true });

router.use(verifyJWT);
router.use(verifyAdminLevel("ADMIN", "SUPER_ADMIN"));

router.get(
  "/",
  verifyPermission("brackets.view"),
  validate(bracketsAdminValidation.editionIdParamSchema, "params"),
  bracketsAdminController.get,
);

router.get(
  "/preview",
  verifyPermission("brackets.create"),
  validate(bracketsAdminValidation.editionIdParamSchema, "params"),
  bracketsAdminController.preview,
);

router.post(
  "/",
  verifyPermission("brackets.create"),
  validate(bracketsAdminValidation.editionIdParamSchema, "params"),
  validate(bracketsAdminValidation.createBracketSchema),
  bracketsAdminController.create,
);

router.patch(
  "/rounds/:roundNumber",
  verifyPermission("brackets.update"),
  validate(bracketsAdminValidation.roundNumberParamSchema, "params"),
  validate(bracketsAdminValidation.updateRoundBestOfSchema),
  bracketsAdminController.updateRound,
);

router.post(
  "/swap",
  verifyPermission("brackets.update"),
  validate(bracketsAdminValidation.editionIdParamSchema, "params"),
  validate(bracketsAdminValidation.swapBracketSlotsSchema),
  bracketsAdminController.swap,
);

router.patch(
  "/status",
  verifyPermission("brackets.update"),
  validate(bracketsAdminValidation.editionIdParamSchema, "params"),
  validate(bracketsAdminValidation.updateBracketStatusSchema),
  bracketsAdminController.updateStatus,
);

router.delete(
  "/",
  verifyPermission("brackets.delete"),
  validate(bracketsAdminValidation.editionIdParamSchema, "params"),
  bracketsAdminController.remove,
);

export default router;
