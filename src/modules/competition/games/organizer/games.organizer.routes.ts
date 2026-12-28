import { Router } from "express";
import validate from "../../../../middleware/validate.ts";
import verifyJWT from "../../../../middleware/auth/verifyJWT.middleware.ts";
import resolveOrganizerContext from "../../../../middleware/auth/resolveOrganizerContext.middleware.ts";
import verifyOrganizerPermission from "../../../../middleware/auth/verifyOrganizerPermission.middleware.ts";
import gamesValidation from "../admin/games.admin.validation.ts";
import gamesOrganizerController from "./games.organizer.controller.ts";

const router = Router({ mergeParams: true });

router.use(verifyJWT);
router.use(resolveOrganizerContext);

router.get(
  "/",
  verifyOrganizerPermission("games.view"),
  validate(gamesValidation.editionIdParamSchema, "params"),
  validate(gamesValidation.adminGamesListQuerySchema, "query"),
  gamesOrganizerController.list,
);

router.get(
  "/:gameId",
  verifyOrganizerPermission("games.view"),
  validate(gamesValidation.gameIdParamSchema, "params"),
  gamesOrganizerController.get,
);

router.post(
  "/",
  verifyOrganizerPermission("games.create"),
  validate(gamesValidation.createGameSchema),
  validate(gamesValidation.editionIdParamSchema, "params"),
  gamesOrganizerController.create,
);

router.put(
  "/:gameId",
  verifyOrganizerPermission("games.update"),
  validate(gamesValidation.gameIdParamSchema, "params"),
  validate(gamesValidation.updateGameScheduleSchema),
  gamesOrganizerController.updateSchedule,
);

router.patch(
  "/:gameId/status",
  verifyOrganizerPermission("games.update"),
  validate(gamesValidation.gameIdParamSchema, "params"),
  validate(gamesValidation.updateGameStatusSchema),
  gamesOrganizerController.updateStatus,
);

router.put(
  "/:gameId/result",
  verifyOrganizerPermission("games.result"),
  validate(gamesValidation.gameIdParamSchema, "params"),
  validate(gamesValidation.enterGameResultSchema),
  gamesOrganizerController.enterResult,
);

router.delete(
  "/:gameId/result",
  verifyOrganizerPermission("games.result"),
  validate(gamesValidation.gameIdParamSchema, "params"),
  gamesOrganizerController.clearResult,
);

router.delete(
  "/:gameId",
  verifyOrganizerPermission("games.delete"),
  validate(gamesValidation.gameIdParamSchema, "params"),
  gamesOrganizerController.remove,
);

export default router;
