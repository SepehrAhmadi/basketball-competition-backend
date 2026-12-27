import { Router } from "express";
import organizerTypesController from "./organizer-types.controller.ts";

const router = Router();

router.get("/", organizerTypesController.getAll);

export default router;
