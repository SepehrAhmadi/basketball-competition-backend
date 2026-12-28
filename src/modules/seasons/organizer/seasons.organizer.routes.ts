import { Router } from "express";
import validate from "../../../middleware/validate.ts";
import verifyJWT from "../../../middleware/auth/verifyJWT.middleware.ts";
import resolveOrganizerContext from "../../../middleware/auth/resolveOrganizerContext.middleware.ts";
import verifyOrganizerPermission from "../../../middleware/auth/verifyOrganizerPermission.middleware.ts";
import seasonValidation from "../seasons.validation.ts";
import seasonsOrganizerController from "./seasons.organizer.controller.ts";

const router = Router();

router.use(verifyJWT);
router.use(resolveOrganizerContext);

router.get(
  "/",
  verifyOrganizerPermission("seasons.view"),
  validate(seasonValidation.seasonListQuerySchema, "query"),
  seasonsOrganizerController.list,
);

router.get(
  "/:seasonId",
  verifyOrganizerPermission("seasons.view"),
  validate(seasonValidation.seasonIdParamSchema, "params"),
  seasonsOrganizerController.getById,
);

router.post(
  "/",
  verifyOrganizerPermission("seasons.create"),
  validate(seasonValidation.createSeasonSchema),
  seasonsOrganizerController.create,
);

router.put(
  "/:seasonId",
  verifyOrganizerPermission("seasons.update"),
  validate(seasonValidation.seasonIdParamSchema, "params"),
  validate(seasonValidation.updateSeasonSchema),
  seasonsOrganizerController.update,
);

router.delete(
  "/:seasonId",
  verifyOrganizerPermission("seasons.delete"),
  validate(seasonValidation.seasonIdParamSchema, "params"),
  seasonsOrganizerController.remove,
);

export default router;
