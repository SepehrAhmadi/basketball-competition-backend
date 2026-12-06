import { Router } from "express";
import validate from "../../../middleware/validate.ts";
import optionalJWT from "../../../middleware/auth/optionalJWT.middleware.ts";
import { optionalActor } from "../../../middleware/auth/attachActor.middleware.ts";
import { editionIdParamSchema } from "../../../shared/schemas.validation.ts";
import groupsController from "./groups.controller.ts";

const router = Router({ mergeParams: true });

router.get(
  "/",
  optionalJWT,
  optionalActor,
  validate(editionIdParamSchema, "params"),
  groupsController.list,
);

export default router;
