import { Router } from "express";
import organizerEntityKindsController from "./organizer-entity-kinds.controller.ts";

const router = Router();

router.get("/", organizerEntityKindsController.getAll);

export default router;
