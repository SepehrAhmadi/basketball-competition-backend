import { Router } from "express";
import optionalJWT from "../../middleware/auth/optionalJWT.middleware.ts";
import { optionalActor } from "../../middleware/auth/attachActor.middleware.ts";
import homeController from "./home.controller.ts";

const router = Router();

router.get("/", optionalJWT, optionalActor, homeController.getHome);

export default router;
