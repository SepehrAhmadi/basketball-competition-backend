import { Router } from "express";
import validate from "../../../middleware/validate.ts";
import optionalJWT from "../../../middleware/auth/optionalJWT.middleware.ts";
import { optionalActor } from "../../../middleware/auth/attachActor.middleware.ts";
import { seriesIdParamSchema } from "./league-series.validation.ts";
import leagueSeriesController from "./league-series.controller.ts";

const router = Router();

router.get(
  "/:seriesId",
  optionalJWT,
  optionalActor,
  validate(seriesIdParamSchema, "params"),
  leagueSeriesController.getPublic,
);

export default router;
