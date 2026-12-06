import { Router } from "express";
import validate from "../../../middleware/validate.ts";
import verifyJWT from "../../../middleware/auth/verifyJWT.middleware.ts";
import optionalJWT from "../../../middleware/auth/optionalJWT.middleware.ts";
import {
  attachActor,
  optionalActor,
} from "../../../middleware/auth/attachActor.middleware.ts";
import leagueEditionsValidation from "./league-editions.validation.ts";
import leagueEditionsController from "./league-editions.controller.ts";

const router = Router();

router.get(
  "/me",
  verifyJWT,
  attachActor,
  validate(leagueEditionsValidation.myLeagueEditionsQuerySchema, "query"),
  leagueEditionsController.listMine,
);

router.get(
  "/",
  optionalJWT,
  optionalActor,
  validate(leagueEditionsValidation.publicLeagueEditionListQuerySchema, "query"),
  leagueEditionsController.listPublic,
);

router.get(
  "/:editionId",
  optionalJWT,
  optionalActor,
  validate(leagueEditionsValidation.editionIdParamSchema, "params"),
  leagueEditionsController.getPublic,
);

router.get(
  "/:editionId/my-teams",
  verifyJWT,
  attachActor,
  validate(leagueEditionsValidation.editionIdParamSchema, "params"),
  leagueEditionsController.listMyTeams,
);

router.get(
  "/:editionId/eligible-teams",
  verifyJWT,
  attachActor,
  validate(leagueEditionsValidation.editionIdParamSchema, "params"),
  validate(leagueEditionsValidation.eligibleTeamsQuerySchema, "query"),
  leagueEditionsController.listEligible,
);

router.get(
  "/:editionId/teams",
  optionalJWT,
  optionalActor,
  validate(leagueEditionsValidation.editionIdParamSchema, "params"),
  validate(leagueEditionsValidation.leagueTeamsQuerySchema, "query"),
  leagueEditionsController.listTeams,
);

router.get(
  "/:editionId/teams/:leagueTeamId",
  optionalJWT,
  optionalActor,
  validate(leagueEditionsValidation.leagueTeamParamSchema, "params"),
  leagueEditionsController.getTeam,
);

router.get(
  "/:editionId/teams/:leagueTeamId/members",
  optionalJWT,
  optionalActor,
  validate(leagueEditionsValidation.leagueTeamParamSchema, "params"),
  validate(leagueEditionsValidation.membersQuerySchema, "query"),
  leagueEditionsController.listMembers,
);

router.post(
  "/:editionId/teams",
  verifyJWT,
  attachActor,
  validate(leagueEditionsValidation.editionIdParamSchema, "params"),
  validate(leagueEditionsValidation.registerTeamSchema),
  leagueEditionsController.register,
);

router.delete(
  "/:editionId/teams/:leagueTeamId",
  verifyJWT,
  attachActor,
  validate(leagueEditionsValidation.leagueTeamParamSchema, "params"),
  leagueEditionsController.unregister,
);

router.get(
  "/:editionId/teams/:leagueTeamId/members/candidates",
  verifyJWT,
  attachActor,
  validate(leagueEditionsValidation.leagueTeamParamSchema, "params"),
  validate(leagueEditionsValidation.candidatesQuerySchema, "query"),
  leagueEditionsController.listCandidates,
);

router.post(
  "/:editionId/teams/:leagueTeamId/members",
  verifyJWT,
  attachActor,
  validate(leagueEditionsValidation.leagueTeamParamSchema, "params"),
  validate(leagueEditionsValidation.addMembersSchema),
  leagueEditionsController.addMembers,
);

router.delete(
  "/:editionId/teams/:leagueTeamId/members/:memberId",
  verifyJWT,
  attachActor,
  validate(leagueEditionsValidation.leagueMemberParamSchema, "params"),
  leagueEditionsController.removeMember,
);

export default router;
