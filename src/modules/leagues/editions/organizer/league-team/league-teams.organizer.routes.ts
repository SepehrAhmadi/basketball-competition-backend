import { Router } from "express";
import validate from "../../../../../middleware/validate.ts";
import verifyJWT from "../../../../../middleware/auth/verifyJWT.middleware.ts";
import resolveOrganizerContext from "../../../../../middleware/auth/resolveOrganizerContext.middleware.ts";
import verifyOrganizerPermission from "../../../../../middleware/auth/verifyOrganizerPermission.middleware.ts";
import leagueTeamsValidation from "../../league-editions.validation.ts";
import leagueTeamsOrganizerController from "./league-teams.organizer.controller.ts";

const router = Router({ mergeParams: true });

router.use(verifyJWT);
router.use(resolveOrganizerContext);

router.get(
  "/",
  verifyOrganizerPermission("league-teams.view"),
  validate(leagueTeamsValidation.editionIdParamSchema, "params"),
  validate(leagueTeamsValidation.leagueTeamsQuerySchema, "query"),
  leagueTeamsOrganizerController.list,
);

router.post(
  "/",
  verifyOrganizerPermission("league-teams.create"),
  validate(leagueTeamsValidation.editionIdParamSchema, "params"),
  validate(leagueTeamsValidation.adminRegisterTeamSchema),
  leagueTeamsOrganizerController.register,
);

router.delete(
  "/:leagueTeamId",
  verifyOrganizerPermission("league-teams.delete"),
  validate(leagueTeamsValidation.leagueTeamParamSchema, "params"),
  leagueTeamsOrganizerController.unregister,
);

router.get(
  "/:leagueTeamId/members/candidates",
  verifyOrganizerPermission("league-roster.view"),
  validate(leagueTeamsValidation.leagueTeamParamSchema, "params"),
  validate(leagueTeamsValidation.candidatesQuerySchema, "query"),
  leagueTeamsOrganizerController.listCandidates,
);

router.get(
  "/:leagueTeamId/members",
  verifyOrganizerPermission("league-roster.view"),
  validate(leagueTeamsValidation.leagueTeamParamSchema, "params"),
  validate(leagueTeamsValidation.membersQuerySchema, "query"),
  leagueTeamsOrganizerController.listMembers,
);

router.post(
  "/:leagueTeamId/members",
  verifyOrganizerPermission("league-roster.create"),
  validate(leagueTeamsValidation.leagueTeamParamSchema, "params"),
  validate(leagueTeamsValidation.addMembersSchema),
  leagueTeamsOrganizerController.addMembers,
);

router.delete(
  "/:leagueTeamId/members/:memberId",
  verifyOrganizerPermission("league-roster.delete"),
  validate(leagueTeamsValidation.leagueMemberParamSchema, "params"),
  leagueTeamsOrganizerController.removeMember,
);

export const organizerEligibleTeamsRouter = Router({ mergeParams: true });

organizerEligibleTeamsRouter.use(verifyJWT);
organizerEligibleTeamsRouter.use(resolveOrganizerContext);

organizerEligibleTeamsRouter.get(
  "/",
  verifyOrganizerPermission("league-teams.create"),
  validate(leagueTeamsValidation.editionIdParamSchema, "params"),
  validate(leagueTeamsValidation.eligibleTeamsQuerySchema, "query"),
  leagueTeamsOrganizerController.listEligible,
);

export default router;
