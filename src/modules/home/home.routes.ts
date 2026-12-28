import { Router } from "express";
import optionalJWT from "../../middleware/auth/optionalJWT.middleware.ts";
import { optionalActor } from "../../middleware/auth/attachActor.middleware.ts";
import validate from "../../middleware/validate.ts";
import homeValidation from "./home.validation.ts";
import homeController from "./home.controller.ts";

const router = Router();

router.get(
  "/",
  optionalJWT,
  optionalActor,
  validate(homeValidation.homeQuerySchema, "query"),
  homeController.getHome,
);

export default router;
