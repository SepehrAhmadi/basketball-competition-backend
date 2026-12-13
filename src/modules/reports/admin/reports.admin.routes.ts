import { Router } from "express";
import validate from "../../../middleware/validate.ts";
import verifyJWT from "../../../middleware/auth/verifyJWT.middleware.ts";
import verifyAdminLevel from "../../../middleware/auth/verifyAdminLevel.middleware.ts";
import verifyPermission from "../../../middleware/auth/verifyPermission.middleware.ts";
import reportsAdminValidation from "./reports.admin.validation.ts";
import reportsAdminController from "./reports.admin.controller.ts";

const router = Router();

router.use(verifyJWT);
router.use(verifyAdminLevel("ADMIN", "SUPER_ADMIN"));

router.get(
  "/dashboard",
  verifyPermission("reports.view"),
  reportsAdminController.getDashboard,
);

router.get(
  "/players",
  verifyPermission("reports.view"),
  validate(reportsAdminValidation.adminPlayersReportQuerySchema, "query"),
  reportsAdminController.getPlayers,
);

router.get(
  "/players/:userId/game-log",
  verifyPermission("reports.view"),
  validate(reportsAdminValidation.adminPlayerGameLogParamSchema, "params"),
  validate(reportsAdminValidation.adminPlayerGameLogQuerySchema, "query"),
  reportsAdminController.getPlayerGameLog,
);

router.get(
  "/teams",
  verifyPermission("reports.view"),
  validate(reportsAdminValidation.adminTeamsReportQuerySchema, "query"),
  reportsAdminController.getTeams,
);

router.get(
  "/teams/:teamId/detail",
  verifyPermission("reports.view"),
  validate(reportsAdminValidation.adminTeamDetailParamSchema, "params"),
  validate(reportsAdminValidation.adminTeamDetailQuerySchema, "query"),
  reportsAdminController.getTeamDetail,
);

router.get(
  "/competitions",
  verifyPermission("reports.view"),
  validate(reportsAdminValidation.adminCompetitionsReportQuerySchema, "query"),
  reportsAdminController.getCompetitions,
);

router.get(
  "/organizations",
  verifyPermission("reports.view"),
  validate(reportsAdminValidation.adminOrganizationsReportQuerySchema, "query"),
  reportsAdminController.getOrganizations,
);

router.get(
  "/audit",
  verifyPermission("reports.audit.view"),
  validate(reportsAdminValidation.adminAuditReportQuerySchema, "query"),
  reportsAdminController.getAudit,
);

export default router;
