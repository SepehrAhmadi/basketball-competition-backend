import { Router } from "express";
import validate from "../../../../middleware/validate.ts";
import { idParamSchema } from "../../../../shared/schemas.validation.ts";
import usersPublicValidation from "./users.public.validation.ts";
import usersPublicController from "./users.public.controller.ts";

const router = Router();

router.get(
  "/:id",
  validate(idParamSchema, "params"),
  usersPublicController.getById,
);

router.get(
  "/:id/stats",
  validate(idParamSchema, "params"),
  validate(usersPublicValidation.publicUserScopeQuerySchema, "query"),
  usersPublicController.getStats,
);

router.get(
  "/:id/game-log",
  validate(idParamSchema, "params"),
  validate(usersPublicValidation.publicUserGameLogQuerySchema, "query"),
  usersPublicController.getGameLog,
);

export default router;
