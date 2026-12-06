import { Router } from "express";
import validate from "../../../middleware/validate.ts";
import verifyJWT from "../../../middleware/auth/verifyJWT.middleware.ts";
import optionalJWT from "../../../middleware/auth/optionalJWT.middleware.ts";
import {
  attachActor,
  optionalActor,
} from "../../../middleware/auth/attachActor.middleware.ts";
import leagueSeriesValidation from "./league-series.validation.ts";
import leagueSeriesController from "./league-series.controller.ts";

const router = Router();

router.get(
  "/",
  optionalJWT,
  optionalActor,
  validate(leagueSeriesValidation.publicSeriesListQuerySchema, "query"),
  leagueSeriesController.list,
);

router.get(
  "/me",
  verifyJWT,
  attachActor,
  validate(leagueSeriesValidation.mySeriesListQuerySchema, "query"),
  leagueSeriesController.listMine,
);

router.get(
  "/:seriesId",
  optionalJWT,
  optionalActor,
  validate(leagueSeriesValidation.seriesIdParamSchema, "params"),
  leagueSeriesController.getPublic,
);

export default router;
