import { Router } from "express";
import validate from "../../../../middleware/validate.ts";
import verifyJWT from "../../../../middleware/auth/verifyJWT.middleware.ts";
import verifyAdminLevel from "../../../../middleware/auth/verifyAdminLevel.middleware.ts";
import verifyPermission from "../../../../middleware/auth/verifyPermission.middleware.ts";
import { liveScoresheetLimiter } from "../../../../middleware/rateLimit.middleware.ts";
import playerStatsAdminValidation from "./player-stats.admin.validation.ts";
import playerStatsAdminController from "./player-stats.admin.controller.ts";

const router = Router({ mergeParams: true });

router.use(verifyJWT);
router.use(verifyAdminLevel("ADMIN", "SUPER_ADMIN"));
router.use(liveScoresheetLimiter);

router.get(
  "/",
  verifyPermission("games.view"),
  validate(playerStatsAdminValidation.gameIdParamSchema, "params"),
  playerStatsAdminController.get,
);

router.put(
  "/lineup",
  verifyPermission("games.result"),
  validate(playerStatsAdminValidation.gameIdParamSchema, "params"),
  validate(playerStatsAdminValidation.updateLineupSchema),
  playerStatsAdminController.updateLineup,
);

router.patch(
  "/period",
  verifyPermission("games.result"),
  validate(playerStatsAdminValidation.gameIdParamSchema, "params"),
  validate(playerStatsAdminValidation.updatePeriodSchema),
  playerStatsAdminController.updatePeriod,
);

router.post(
  "/events",
  verifyPermission("games.result"),
  validate(playerStatsAdminValidation.gameIdParamSchema, "params"),
  validate(playerStatsAdminValidation.recordEventSchema),
  playerStatsAdminController.recordEvent,
);

router.delete(
  "/events/:eventId",
  verifyPermission("games.result"),
  validate(playerStatsAdminValidation.eventIdParamSchema, "params"),
  playerStatsAdminController.deleteEvent,
);

router.post(
  "/finish",
  verifyPermission("games.result"),
  validate(playerStatsAdminValidation.gameIdParamSchema, "params"),
  validate(playerStatsAdminValidation.finishScoresheetSchema),
  playerStatsAdminController.finish,
);

router.put(
  "/stats",
  verifyPermission("games.result"),
  validate(playerStatsAdminValidation.gameIdParamSchema, "params"),
  validate(playerStatsAdminValidation.saveManualStatsSchema),
  playerStatsAdminController.saveManualStats,
);

export default router;
