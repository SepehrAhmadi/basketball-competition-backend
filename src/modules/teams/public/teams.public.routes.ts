import { Router } from "express";
import validate from "../../../middleware/validate.ts";
import { idParamSchema } from "../../../shared/schemas.validation.ts";
import teamsPublicValidation from "./teams.public.validation.ts";
import teamsPublicController from "./teams.public.controller.ts";

const router = Router();

router.get(
  "/:id",
  validate(idParamSchema, "params"),
  teamsPublicController.getById,
);

router.get(
  "/:id/stats",
  validate(idParamSchema, "params"),
  validate(teamsPublicValidation.publicTeamScopeQuerySchema, "query"),
  teamsPublicController.getStats,
);

router.get(
  "/:id/games",
  validate(idParamSchema, "params"),
  validate(teamsPublicValidation.publicTeamGamesQuerySchema, "query"),
  teamsPublicController.getGames,
);

router.get(
  "/:id/roster",
  validate(idParamSchema, "params"),
  validate(teamsPublicValidation.publicTeamRosterQuerySchema, "query"),
  teamsPublicController.getRoster,
);

export default router;
