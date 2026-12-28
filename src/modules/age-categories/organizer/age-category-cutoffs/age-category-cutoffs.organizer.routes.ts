import { Router } from "express";
import validate from "../../../../middleware/validate.ts";
import verifyJWT from "../../../../middleware/auth/verifyJWT.middleware.ts";
import resolveOrganizerContext from "../../../../middleware/auth/resolveOrganizerContext.middleware.ts";
import verifyOrganizerPermission from "../../../../middleware/auth/verifyOrganizerPermission.middleware.ts";
import cutoffsValidation from "../../admin/age-category-cutoffs/age-category-cutoffs.admin.validation.ts";
import cutoffsOrganizerController from "./age-category-cutoffs.organizer.controller.ts";

const router = Router();

router.use(verifyJWT);
router.use(resolveOrganizerContext);

router.get(
  "/",
  verifyOrganizerPermission("age-category-cutoffs.view", "leagues.view"),
  validate(cutoffsValidation.cutoffListQuerySchema, "query"),
  cutoffsOrganizerController.list,
);

router.get(
  "/:cutoffId",
  verifyOrganizerPermission("age-category-cutoffs.view"),
  validate(cutoffsValidation.cutoffIdParamSchema, "params"),
  cutoffsOrganizerController.getById,
);

router.post(
  "/",
  verifyOrganizerPermission("age-category-cutoffs.create"),
  validate(cutoffsValidation.createCutoffSchema),
  cutoffsOrganizerController.create,
);

router.put(
  "/:cutoffId",
  verifyOrganizerPermission("age-category-cutoffs.update"),
  validate(cutoffsValidation.cutoffIdParamSchema, "params"),
  validate(cutoffsValidation.updateCutoffSchema),
  cutoffsOrganizerController.update,
);

router.delete(
  "/:cutoffId",
  verifyOrganizerPermission("age-category-cutoffs.delete"),
  validate(cutoffsValidation.cutoffIdParamSchema, "params"),
  cutoffsOrganizerController.remove,
);

export default router;
