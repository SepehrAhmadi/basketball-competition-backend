import { Router } from "express";
import validate from "../../../middleware/validate.ts";
import gamesScheduleValidation from "./games.schedule.validation.ts";
import gamesScheduleController from "./games.schedule.controller.ts";

const router = Router();

router.get(
  "/schedule",
  validate(gamesScheduleValidation.scheduleQuerySchema, "query"),
  gamesScheduleController.getSchedule,
);

export default router;
