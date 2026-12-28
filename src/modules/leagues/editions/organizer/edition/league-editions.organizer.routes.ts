import { Router } from "express";
import validate from "../../../../../middleware/validate.ts";
import verifyJWT from "../../../../../middleware/auth/verifyJWT.middleware.ts";
import resolveOrganizerContext from "../../../../../middleware/auth/resolveOrganizerContext.middleware.ts";
import verifyOrganizerPermission from "../../../../../middleware/auth/verifyOrganizerPermission.middleware.ts";
import leagueEditionsValidation from "../../admin/edition/league-editions.admin.validation.ts";
import leagueEditionsOrganizerController from "./league-editions.organizer.controller.ts";

const router = Router();

router.use(verifyJWT);
router.use(resolveOrganizerContext);

router.get(
  "/",
  verifyOrganizerPermission("leagues.view"),
  validate(leagueEditionsValidation.adminLeagueEditionListQuerySchema, "query"),
  leagueEditionsOrganizerController.list,
);

router.get(
  "/:editionId",
  verifyOrganizerPermission("leagues.view"),
  validate(leagueEditionsValidation.editionIdParamSchema, "params"),
  leagueEditionsOrganizerController.getById,
);

router.post(
  "/",
  verifyOrganizerPermission("leagues.create"),
  validate(leagueEditionsValidation.createLeagueEditionSchema),
  leagueEditionsOrganizerController.create,
);

router.put(
  "/:editionId",
  verifyOrganizerPermission("leagues.update"),
  validate(leagueEditionsValidation.editionIdParamSchema, "params"),
  validate(leagueEditionsValidation.updateLeagueEditionSchema),
  leagueEditionsOrganizerController.update,
);

router.patch(
  "/:editionId/status",
  verifyOrganizerPermission("leagues.update"),
  validate(leagueEditionsValidation.editionIdParamSchema, "params"),
  validate(leagueEditionsValidation.updateLeagueEditionStatusSchema),
  leagueEditionsOrganizerController.updateStatus,
);

router.delete(
  "/:editionId",
  verifyOrganizerPermission("leagues.delete"),
  validate(leagueEditionsValidation.editionIdParamSchema, "params"),
  leagueEditionsOrganizerController.remove,
);

export default router;
