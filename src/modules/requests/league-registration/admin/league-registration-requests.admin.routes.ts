import { Router } from "express";
import validate from "../../../../middleware/validate.ts";
import verifyJWT from "../../../../middleware/auth/verifyJWT.middleware.ts";
import verifyAdminLevel from "../../../../middleware/auth/verifyAdminLevel.middleware.ts";
import verifyPermission from "../../../../middleware/auth/verifyPermission.middleware.ts";
import validation from "./league-registration-requests.admin.validation.ts";
import controller from "./league-registration-requests.admin.controller.ts";

const router = Router();

router.use(verifyJWT);
router.use(verifyAdminLevel("ADMIN", "SUPER_ADMIN"));

router.get(
  "/",
  verifyPermission("league-registrations.view", "league-teams.view"),
  validate(validation.adminRegistrationRequestsQuerySchema, "query"),
  controller.list,
);

router.get(
  "/summary",
  verifyPermission("league-registrations.view"),
  controller.summary,
);

router.post(
  "/:requestId/approve",
  verifyPermission("league-registrations.review"),
  validate(validation.registrationRequestIdParamSchema, "params"),
  controller.approve,
);

router.post(
  "/:requestId/reject",
  verifyPermission("league-registrations.review"),
  validate(validation.registrationRequestIdParamSchema, "params"),
  validate(validation.rejectLeagueRegistrationRequestSchema),
  controller.reject,
);

router.post(
  "/:requestId/cancel",
  verifyPermission("league-teams.create", "league-registrations.review"),
  validate(validation.registrationRequestIdParamSchema, "params"),
  controller.cancel,
);

export default router;
