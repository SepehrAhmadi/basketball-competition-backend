import { Router } from "express";
import validate from "../../../../middleware/validate.ts";
import verifyJWT from "../../../../middleware/auth/verifyJWT.middleware.ts";
import verifyAdminLevel from "../../../../middleware/auth/verifyAdminLevel.middleware.ts";
import verifyPermission from "../../../../middleware/auth/verifyPermission.middleware.ts";
import leagueSeriesAdminValidation from "./league-series.admin.validation.ts";
import leagueSeriesAdminController from "./league-series.admin.controller.ts";
import createUploader from "../../../../middleware/upload/createUploader.ts";
import { writeActionLimiter } from "../../../../middleware/rateLimit.middleware.ts";
import uploadConfig from "../../../../config/upload.config.ts";
import { seriesIdParamSchema } from "../league-series.validation.ts";

const router = Router();

router.use(verifyJWT);
router.use(verifyAdminLevel("ADMIN", "SUPER_ADMIN"));

router.get(
  "/",
  verifyPermission("league-series.view"),
  validate(leagueSeriesAdminValidation.adminLeagueSeriesListQuerySchema, "query"),
  leagueSeriesAdminController.list,
);

router.get(
  "/:seriesId",
  verifyPermission("league-series.view"),
  validate(seriesIdParamSchema, "params"),
  leagueSeriesAdminController.getById,
);

const seriesLogoUploader = createUploader({
  destination: "league-series",
  ...uploadConfig.leagueSeriesLogo,
});

router.post(
  "/",
  verifyPermission("league-series.create"),
  writeActionLimiter,
  seriesLogoUploader.single("logo"),
  validate(leagueSeriesAdminValidation.createLeagueSeriesSchema),
  leagueSeriesAdminController.create,
);

router.put(
  "/:seriesId",
  verifyPermission("league-series.update"),
  writeActionLimiter,
  validate(seriesIdParamSchema, "params"),
  seriesLogoUploader.single("logo"),
  validate(leagueSeriesAdminValidation.updateLeagueSeriesSchema),
  leagueSeriesAdminController.update,
);

router.patch(
  "/:seriesId/status",
  verifyPermission("league-series.update"),
  validate(seriesIdParamSchema, "params"),
  validate(leagueSeriesAdminValidation.updateLeagueSeriesStatusSchema),
  leagueSeriesAdminController.updateStatus,
);

router.delete(
  "/:seriesId",
  verifyPermission("league-series.delete"),
  validate(seriesIdParamSchema, "params"),
  leagueSeriesAdminController.remove,
);

export default router;
