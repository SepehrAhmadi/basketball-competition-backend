import { Router } from "express";
import validate from "../../../middleware/validate.ts";
import verifyJWT from "../../../middleware/auth/verifyJWT.middleware.ts";
import { attachActor } from "../../../middleware/auth/attachActor.middleware.ts";
import { writeActionLimiter } from "../../../middleware/rateLimit.middleware.ts";
import membershipRequestsValidation from "./membership-requests.validation.ts";
import membershipRequestsController from "./membership-requests.controller.ts";

const router = Router();

router.use(verifyJWT);
router.use(attachActor);

router.post(
  "/",
  writeActionLimiter,
  validate(membershipRequestsValidation.createRequestSchema),
  membershipRequestsController.create,
);

router.get(
  "/incoming",
  validate(membershipRequestsValidation.incomingRequestsQuerySchema, "query"),
  membershipRequestsController.listIncoming,
);

router.get(
  "/sent",
  validate(membershipRequestsValidation.sentRequestsQuerySchema, "query"),
  membershipRequestsController.listSent,
);

router.get("/summary", membershipRequestsController.getSummary);

router.post(
  "/:requestId/accept",
  writeActionLimiter,
  validate(membershipRequestsValidation.requestIdParamSchema, "params"),
  membershipRequestsController.accept,
);

router.post(
  "/:requestId/reject",
  writeActionLimiter,
  validate(membershipRequestsValidation.requestIdParamSchema, "params"),
  validate(membershipRequestsValidation.rejectRequestSchema),
  membershipRequestsController.reject,
);

router.post(
  "/:requestId/cancel",
  writeActionLimiter,
  validate(membershipRequestsValidation.requestIdParamSchema, "params"),
  membershipRequestsController.cancel,
);

export default router;
