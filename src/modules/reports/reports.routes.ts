import { Router } from "express";
import validate from "../../middleware/validate.ts";
import reportsValidation from "./reports.validation.ts";
import reportsController from "./reports.controller.ts";

const router = Router();

router.get(
  "/leaders/players",
  validate(reportsValidation.publicPlayerLeadersQuerySchema, "query"),
  reportsController.getPlayerLeaders,
);

router.get(
  "/leaders/teams",
  validate(reportsValidation.publicTeamLeadersQuerySchema, "query"),
  reportsController.getTeamLeaders,
);

router.get(
  "/records",
  validate(reportsValidation.publicRecordsQuerySchema, "query"),
  reportsController.getRecords,
);

export default router;
