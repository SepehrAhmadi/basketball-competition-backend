import { Router } from "express";
import validate from "../../../middleware/validate.ts";
import verifyJWT from "../../../middleware/auth/verifyJWT.middleware.ts";
import dropdownsValidation from "./dropdowns.validation.ts";
import dropdownsController from "./dropdowns.controller.ts";
import dropdownsAdminRoutes from "./admin/dropdowns.admin.routes.ts";

const router = Router();

// Authenticated reference data for filters/forms — no admin gate so every
// logged-in client (admin panel + PWA) can populate dropdowns from the server.
router.use(verifyJWT);

// Admin-only lookups (drafts included).
router.use("/admin", dropdownsAdminRoutes);

router.get("/organization-statuses", dropdownsController.getOrganizationStatuses);
router.get("/team-statuses", dropdownsController.getTeamStatuses);
router.get("/team-member-roles", dropdownsController.getTeamMemberRoles);
router.get("/user-statuses", dropdownsController.getUserStatuses);
router.get("/season-statuses", dropdownsController.getSeasonStatuses);
router.get("/league-series-statuses", dropdownsController.getLeagueSeriesStatuses);

router.get(
  "/organizations",
  validate(dropdownsValidation.dropdownSearchQuerySchema, "query"),
  dropdownsController.getOrganizations,
);

router.get(
  "/teams",
  validate(dropdownsValidation.teamsDropdownQuerySchema, "query"),
  dropdownsController.getTeams,
);

router.get(
  "/seasons",
  validate(dropdownsValidation.dropdownSearchQuerySchema, "query"),
  dropdownsController.getSeasons,
);

router.get(
  "/users",
  validate(dropdownsValidation.usersDropdownQuerySchema, "query"),
  dropdownsController.getUsers,
);

router.get(
  "/age-categories",
  validate(dropdownsValidation.dropdownSearchQuerySchema, "query"),
  dropdownsController.getAgeCategories,
);

export default router;
