import { Router } from "express";
import gameEventTypesController from "./game-event-types.controller.ts";

const router = Router();

router.get("/", gameEventTypesController.getAll);

export default router;
