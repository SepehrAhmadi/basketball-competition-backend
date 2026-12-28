import { Router } from "express";
import validate from "../../../../middleware/validate.ts";
import verifyJWT from "../../../../middleware/auth/verifyJWT.middleware.ts";
import resolveOrganizerContext from "../../../../middleware/auth/resolveOrganizerContext.middleware.ts";
import verifyOrganizerPermission from "../../../../middleware/auth/verifyOrganizerPermission.middleware.ts";
import createUploader from "../../../../middleware/upload/createUploader.ts";
import { writeActionLimiter } from "../../../../middleware/rateLimit.middleware.ts";
import uploadConfig from "../../../../config/upload.config.ts";
import { seriesIdParamSchema } from "../league-series.validation.ts";
import leagueSeriesValidation from "../admin/league-series.admin.validation.ts";
import leagueSeriesOrganizerController from "./league-series.organizer.controller.ts";

const router = Router();

router.use(verifyJWT);
router.use(resolveOrganizerContext);

router.get(
  "/",
  verifyOrganizerPermission("league-series.view"),
  validate(leagueSeriesValidation.adminLeagueSeriesListQuerySchema, "query"),
  leagueSeriesOrganizerController.list,
);

router.get(
  "/:seriesId",
  verifyOrganizerPermission("league-series.view"),
  validate(seriesIdParamSchema, "params"),
  leagueSeriesOrganizerController.getById,
);

const seriesLogoUploader = createUploader({
  destination: "league-series",
  ...uploadConfig.leagueSeriesLogo,
});

router.post(
  "/",
  verifyOrganizerPermission("league-series.create"),
  writeActionLimiter,
  seriesLogoUploader.single("logo"),
  validate(leagueSeriesValidation.createLeagueSeriesSchema),
  leagueSeriesOrganizerController.create,
);

router.put(
  "/:seriesId",
  verifyOrganizerPermission("league-series.update"),
  writeActionLimiter,
  validate(seriesIdParamSchema, "params"),
  seriesLogoUploader.single("logo"),
  validate(leagueSeriesValidation.updateLeagueSeriesSchema),
  leagueSeriesOrganizerController.update,
);

router.patch(
  "/:seriesId/status",
  verifyOrganizerPermission("league-series.update"),
  validate(seriesIdParamSchema, "params"),
  validate(leagueSeriesValidation.updateLeagueSeriesStatusSchema),
  leagueSeriesOrganizerController.updateStatus,
);

router.delete(
  "/:seriesId",
  verifyOrganizerPermission("league-series.delete"),
  validate(seriesIdParamSchema, "params"),
  leagueSeriesOrganizerController.remove,
);

export default router;
