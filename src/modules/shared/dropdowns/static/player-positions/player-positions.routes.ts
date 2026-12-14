import { Router } from "express";
import playerPositionsController from "./player-positions.controller.ts";

const router = Router();

router.get("/", playerPositionsController.getAllPositions);

export default router;
