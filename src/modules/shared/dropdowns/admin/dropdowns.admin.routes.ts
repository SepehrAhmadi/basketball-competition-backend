import { Router } from "express";
import validate from "../../../../middleware/validate.ts";
import verifyJWT from "../../../../middleware/auth/verifyJWT.middleware.ts";
import verifyAdminLevel from "../../../../middleware/auth/verifyAdminLevel.middleware.ts";
import verifyPermission from "../../../../middleware/auth/verifyPermission.middleware.ts";
import dropdownsValidation from "../dropdowns.validation.ts";
import dropdownsController from "../dropdowns.controller.ts";

const router = Router();

router.use(verifyJWT);
router.use(verifyAdminLevel("ADMIN", "SUPER_ADMIN"));

// Admin-only league edition selector: every status is returned, including
// INACTIVE drafts.
router.get(
  "/league-editions",
  verifyPermission("leagues.view", "competition.view", "groups.view", "games.view"),
  validate(dropdownsValidation.adminLeagueEditionDropdownQuerySchema, "query"),
  dropdownsController.getLeagueEditions,
);

router.get(
  "/league-series",
  verifyPermission("league-series.view", "leagues.view"),
  validate(dropdownsValidation.adminLeagueSeriesDropdownQuerySchema, "query"),
  dropdownsController.getLeagueSeries,
);

router.get(
  "/league-groups",
  verifyPermission("groups.view", "games.view", "competition.view"),
  validate(dropdownsValidation.adminLeagueGroupsDropdownQuerySchema, "query"),
  dropdownsController.getLeagueGroups,
);

router.get(
  "/league-teams",
  verifyPermission("league-teams.view", "groups.view", "games.view", "competition.view"),
  validate(dropdownsValidation.adminLeagueTeamsDropdownQuerySchema, "query"),
  dropdownsController.getLeagueTeams,
);

export default router;
