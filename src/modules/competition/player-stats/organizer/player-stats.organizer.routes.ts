import { Router } from "express";
import validate from "../../../../middleware/validate.ts";
import verifyJWT from "../../../../middleware/auth/verifyJWT.middleware.ts";
import resolveOrganizerContext from "../../../../middleware/auth/resolveOrganizerContext.middleware.ts";
import verifyOrganizerPermission from "../../../../middleware/auth/verifyOrganizerPermission.middleware.ts";
import { liveScoresheetLimiter } from "../../../../middleware/rateLimit.middleware.ts";
import playerStatsValidation from "../admin/player-stats.admin.validation.ts";
import playerStatsOrganizerController from "./player-stats.organizer.controller.ts";

const router = Router({ mergeParams: true });

router.use(verifyJWT);
router.use(resolveOrganizerContext);
router.use(liveScoresheetLimiter);

router.get(
  "/",
  verifyOrganizerPermission("games.view"),
  validate(playerStatsValidation.gameIdParamSchema, "params"),
  playerStatsOrganizerController.get,
);

router.put(
  "/lineup",
  verifyOrganizerPermission("games.result"),
  validate(playerStatsValidation.gameIdParamSchema, "params"),
  validate(playerStatsValidation.updateLineupSchema),
  playerStatsOrganizerController.updateLineup,
);

router.patch(
  "/period",
  verifyOrganizerPermission("games.result"),
  validate(playerStatsValidation.gameIdParamSchema, "params"),
  validate(playerStatsValidation.updatePeriodSchema),
  playerStatsOrganizerController.updatePeriod,
);

router.post(
  "/events",
  verifyOrganizerPermission("games.result"),
  validate(playerStatsValidation.gameIdParamSchema, "params"),
  validate(playerStatsValidation.recordEventSchema),
  playerStatsOrganizerController.recordEvent,
);

router.delete(
  "/events/:eventId",
  verifyOrganizerPermission("games.result"),
  validate(playerStatsValidation.eventIdParamSchema, "params"),
  playerStatsOrganizerController.deleteEvent,
);

router.post(
  "/finish",
  verifyOrganizerPermission("games.result"),
  validate(playerStatsValidation.gameIdParamSchema, "params"),
  validate(playerStatsValidation.finishScoresheetSchema),
  playerStatsOrganizerController.finish,
);

router.put(
  "/stats",
  verifyOrganizerPermission("games.result"),
  validate(playerStatsValidation.gameIdParamSchema, "params"),
  validate(playerStatsValidation.saveManualStatsSchema),
  playerStatsOrganizerController.saveManualStats,
);

export default router;
