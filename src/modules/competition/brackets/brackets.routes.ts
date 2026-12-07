import { Router } from "express";
import validate from "../../../middleware/validate.ts";
import optionalJWT from "../../../middleware/auth/optionalJWT.middleware.ts";
import { optionalActor } from "../../../middleware/auth/attachActor.middleware.ts";
import bracketsValidation from "./brackets.validation.ts";
import bracketsController from "./brackets.controller.ts";

const router = Router({ mergeParams: true });

router.get(
  "/",
  optionalJWT,
  optionalActor,
  validate(bracketsValidation.editionIdParamSchema, "params"),
  bracketsController.get,
);

export default router;
