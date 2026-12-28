import { Router } from "express";
import validate from "../../../../middleware/validate.ts";
import verifyJWT from "../../../../middleware/auth/verifyJWT.middleware.ts";
import resolveOrganizerContext from "../../../../middleware/auth/resolveOrganizerContext.middleware.ts";
import verifyOrganizerPermission from "../../../../middleware/auth/verifyOrganizerPermission.middleware.ts";
import dropdownsValidation from "../dropdowns.validation.ts";
import dropdownsOrganizerController from "./dropdowns.organizer.controller.ts";

const router = Router();

router.use(verifyJWT);
router.use(resolveOrganizerContext);

router.get(
  "/seasons",
  verifyOrganizerPermission(
    "seasons.view",
    "age-category-cutoffs.view",
    "leagues.view",
    "reports.view",
  ),
  validate(dropdownsValidation.dropdownSearchQuerySchema, "query"),
  dropdownsOrganizerController.getSeasons,
);

router.get(
  "/age-categories",
  verifyOrganizerPermission(
    "age-category-cutoffs.view",
    "league-series.view",
    "leagues.view",
    "reports.view",
  ),
  validate(dropdownsValidation.dropdownSearchQuerySchema, "query"),
  dropdownsOrganizerController.getAgeCategories,
);

router.get(
  "/organizations",
  verifyOrganizerPermission(
    "league-teams.view",
    "league-teams.create",
    "league-registrations.view",
    "reports.view",
  ),
  validate(dropdownsValidation.dropdownSearchQuerySchema, "query"),
  dropdownsOrganizerController.getOrganizations,
);

router.get(
  "/league-series",
  verifyOrganizerPermission("league-series.view", "leagues.view", "reports.view"),
  validate(dropdownsValidation.adminLeagueSeriesDropdownQuerySchema, "query"),
  dropdownsOrganizerController.getLeagueSeries,
);

router.get(
  "/league-editions",
  verifyOrganizerPermission(
    "leagues.view",
    "competition.view",
    "groups.view",
    "games.view",
    "brackets.view",
    "league-registrations.view",
    "reports.view",
  ),
  validate(dropdownsValidation.adminLeagueEditionDropdownQuerySchema, "query"),
  dropdownsOrganizerController.getLeagueEditions,
);

router.get(
  "/league-groups",
  verifyOrganizerPermission("groups.view", "games.view", "competition.view"),
  validate(dropdownsValidation.adminLeagueGroupsDropdownQuerySchema, "query"),
  dropdownsOrganizerController.getLeagueGroups,
);

router.get(
  "/league-teams",
  verifyOrganizerPermission(
    "league-teams.view",
    "groups.view",
    "games.view",
    "competition.view",
  ),
  validate(dropdownsValidation.adminLeagueTeamsDropdownQuerySchema, "query"),
  dropdownsOrganizerController.getLeagueTeams,
);

export default router;
