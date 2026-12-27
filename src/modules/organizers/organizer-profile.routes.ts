import { Router } from "express";
import verifyJWT from "../../middleware/auth/verifyJWT.middleware.ts";
import resolveOrganizerContext from "../../middleware/auth/resolveOrganizerContext.middleware.ts";
import verifyOrganizerPermission from "../../middleware/auth/verifyOrganizerPermission.middleware.ts";
import { writeActionLimiter } from "../../middleware/rateLimit.middleware.ts";
import {
  uploadOrganizerMedia,
  validateOrganizerMultipartBody,
} from "./lib/organizer.media.ts";
import organizersValidation from "./organizers.validation.ts";
import organizersController from "./organizers.controller.ts";

const router = Router();

router.get(
  "/",
  verifyJWT,
  resolveOrganizerContext,
  organizersController.getProfile,
);

router.put(
  "/",
  verifyJWT,
  writeActionLimiter,
  resolveOrganizerContext,
  verifyOrganizerPermission("organizer.settings.update"),
  uploadOrganizerMedia,
  validateOrganizerMultipartBody(
    organizersValidation.updateOrganizerProfileSchema,
  ),
  organizersController.updateProfile,
);

export default router;
