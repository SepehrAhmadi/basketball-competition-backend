import { Router } from "express";
import validate from "../../../middleware/validate.ts";
import verifyJWT from "../../../middleware/auth/verifyJWT.middleware.ts";
import resolveOrganizerContext from "../../../middleware/auth/resolveOrganizerContext.middleware.ts";
import verifyOrganizerPermission from "../../../middleware/auth/verifyOrganizerPermission.middleware.ts";
import reportsAdminValidation from "../admin/reports.admin.validation.ts";
import reportsOrganizerController from "./reports.organizer.controller.ts";

const router = Router();

router.use(verifyJWT);
router.use(resolveOrganizerContext);

router.get(
  "/players",
  verifyOrganizerPermission("reports.view"),
  validate(reportsAdminValidation.adminPlayersReportQuerySchema, "query"),
  reportsOrganizerController.getPlayers,
);

router.get(
  "/players/:userId/game-log",
  verifyOrganizerPermission("reports.view"),
  validate(reportsAdminValidation.adminPlayerGameLogParamSchema, "params"),
  validate(reportsAdminValidation.adminPlayerGameLogQuerySchema, "query"),
  reportsOrganizerController.getPlayerGameLog,
);

router.get(
  "/teams",
  verifyOrganizerPermission("reports.view"),
  validate(reportsAdminValidation.adminTeamsReportQuerySchema, "query"),
  reportsOrganizerController.getTeams,
);

router.get(
  "/teams/:teamId/detail",
  verifyOrganizerPermission("reports.view"),
  validate(reportsAdminValidation.adminTeamDetailParamSchema, "params"),
  validate(reportsAdminValidation.adminTeamDetailQuerySchema, "query"),
  reportsOrganizerController.getTeamDetail,
);

router.get(
  "/competitions",
  verifyOrganizerPermission("reports.view"),
  validate(reportsAdminValidation.adminCompetitionsReportQuerySchema, "query"),
  reportsOrganizerController.getCompetitions,
);

router.get(
  "/organizations",
  verifyOrganizerPermission("reports.view"),
  validate(reportsAdminValidation.adminOrganizationsReportQuerySchema, "query"),
  reportsOrganizerController.getOrganizations,
);

router.get(
  "/audit",
  verifyOrganizerPermission("reports.audit.view"),
  validate(reportsAdminValidation.adminAuditReportQuerySchema, "query"),
  reportsOrganizerController.getAudit,
);

export default router;
