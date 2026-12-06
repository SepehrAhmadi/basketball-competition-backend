import { Router } from "express";
import validate from "../../../../../middleware/validate.ts";
import verifyJWT from "../../../../../middleware/auth/verifyJWT.middleware.ts";
import verifyAdminLevel from "../../../../../middleware/auth/verifyAdminLevel.middleware.ts";
import verifyPermission from "../../../../../middleware/auth/verifyPermission.middleware.ts";
import leagueEditionsAdminValidation from "./league-editions.admin.validation.ts";
import leagueEditionsAdminController from "./league-editions.admin.controller.ts";

const router = Router();

router.use(verifyJWT);
router.use(verifyAdminLevel("ADMIN", "SUPER_ADMIN"));

router.get(
  "/",
  verifyPermission("leagues.view"),
  validate(leagueEditionsAdminValidation.adminLeagueEditionListQuerySchema, "query"),
  leagueEditionsAdminController.list,
);

router.get(
  "/:editionId",
  verifyPermission("leagues.view"),
  validate(leagueEditionsAdminValidation.editionIdParamSchema, "params"),
  leagueEditionsAdminController.getById,
);

router.post(
  "/",
  verifyPermission("leagues.create"),
  validate(leagueEditionsAdminValidation.createLeagueEditionSchema),
  leagueEditionsAdminController.create,
);

router.put(
  "/:editionId",
  verifyPermission("leagues.update"),
  validate(leagueEditionsAdminValidation.editionIdParamSchema, "params"),
  validate(leagueEditionsAdminValidation.updateLeagueEditionSchema),
  leagueEditionsAdminController.update,
);

router.patch(
  "/:editionId/status",
  verifyPermission("leagues.update"),
  validate(leagueEditionsAdminValidation.editionIdParamSchema, "params"),
  validate(leagueEditionsAdminValidation.updateLeagueEditionStatusSchema),
  leagueEditionsAdminController.updateStatus,
);

router.delete(
  "/:editionId",
  verifyPermission("leagues.delete"),
  validate(leagueEditionsAdminValidation.editionIdParamSchema, "params"),
  leagueEditionsAdminController.remove,
);

export default router;
