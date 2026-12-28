import { Router } from "express";
import validate from "../../../../middleware/validate.ts";
import verifyJWT from "../../../../middleware/auth/verifyJWT.middleware.ts";
import resolveOrganizerContext from "../../../../middleware/auth/resolveOrganizerContext.middleware.ts";
import verifyOrganizerPermission from "../../../../middleware/auth/verifyOrganizerPermission.middleware.ts";
import validation from "../admin/league-registration-requests.admin.validation.ts";
import controller from "./league-registration-requests.organizer.controller.ts";

const router = Router();

router.use(verifyJWT);
router.use(resolveOrganizerContext);

router.get(
  "/",
  verifyOrganizerPermission("league-registrations.view", "league-teams.view"),
  validate(validation.adminRegistrationRequestsQuerySchema, "query"),
  controller.list,
);

router.get(
  "/summary",
  verifyOrganizerPermission("league-registrations.view"),
  controller.summary,
);

router.post(
  "/:requestId/approve",
  verifyOrganizerPermission("league-registrations.review"),
  validate(validation.registrationRequestIdParamSchema, "params"),
  controller.approve,
);

router.post(
  "/:requestId/reject",
  verifyOrganizerPermission("league-registrations.review"),
  validate(validation.registrationRequestIdParamSchema, "params"),
  validate(validation.rejectLeagueRegistrationRequestSchema),
  controller.reject,
);

router.post(
  "/:requestId/cancel",
  verifyOrganizerPermission("league-teams.create", "league-registrations.review"),
  validate(validation.registrationRequestIdParamSchema, "params"),
  controller.cancel,
);

export default router;
