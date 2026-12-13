import { Router } from "express";
import validate from "../../../middleware/validate.ts";
import { idParamSchema } from "../../../shared/schemas.validation.ts";
import organizationsPublicController from "./organizations.public.controller.ts";

const router = Router();

router.get(
  "/:id",
  validate(idParamSchema, "params"),
  organizationsPublicController.getById,
);

export default router;
