import { Router } from "express";
import validate from "../../../middleware/validate.ts";
import optionalJWT from "../../../middleware/auth/optionalJWT.middleware.ts";
import { optionalActor } from "../../../middleware/auth/attachActor.middleware.ts";
import playerStatsValidation from "./player-stats.validation.ts";
import playerStatsController from "./player-stats.controller.ts";

const router = Router({ mergeParams: true });

router.get(
  "/",
  optionalJWT,
  optionalActor,
  validate(playerStatsValidation.gameIdParamSchema, "params"),
  playerStatsController.get,
);

export default router;
