import { Router } from "express";
import validate from "../../middleware/validate.ts";
import directoryValidation from "./directory.validation.ts";
import directoryController from "./directory.controller.ts";

const router = Router();

router.get(
  "/",
  validate(directoryValidation.directoryQuerySchema, "query"),
  directoryController.list,
);

export default router;
