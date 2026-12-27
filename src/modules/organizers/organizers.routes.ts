import { Router } from "express";
import verifyJWT from "../../middleware/auth/verifyJWT.middleware.ts";
import validate from "../../middleware/validate.ts";
import { writeActionLimiter } from "../../middleware/rateLimit.middleware.ts";
import {
  uploadOrganizerMedia,
  validateOrganizerMultipartBody,
} from "./lib/organizer.media.ts";
import organizersValidation from "./organizers.validation.ts";
import organizersController from "./organizers.controller.ts";

const router = Router();

router.get("/mine", verifyJWT, organizersController.listMine);

router.get(
  "/check-slug",
  verifyJWT,
  validate(organizersValidation.checkSlugQuerySchema, "query"),
  organizersController.checkSlug,
);

router.post(
  "/",
  verifyJWT,
  writeActionLimiter,
  uploadOrganizerMedia,
  validateOrganizerMultipartBody(organizersValidation.createOrganizerSchema),
  organizersController.create,
);

export default router;
