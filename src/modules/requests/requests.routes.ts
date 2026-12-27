import { Router } from "express";
import validate from "../../middleware/validate.ts";
import verifyJWT from "../../middleware/auth/verifyJWT.middleware.ts";
import { attachActor } from "../../middleware/auth/attachActor.middleware.ts";
import membershipRequestsRoutes from "./membership/membership-requests.routes.ts";
import sentFeedValidation from "./feed/sent/sent-feed.validation.ts";
import sentFeedController from "./feed/sent/sent-feed.controller.ts";
import incomingFeedValidation from "./feed/incoming/incoming-feed.validation.ts";
import incomingFeedController from "./feed/incoming/incoming-feed.controller.ts";

const router = Router();

router.get(
  "/incoming",
  verifyJWT,
  attachActor,
  validate(incomingFeedValidation.incomingFeedQuerySchema, "query"),
  incomingFeedController.listIncoming,
);

router.get(
  "/summary",
  verifyJWT,
  attachActor,
  incomingFeedController.getSummary,
);

router.get(
  "/sent",
  verifyJWT,
  attachActor,
  validate(sentFeedValidation.sentFeedQuerySchema, "query"),
  sentFeedController.listSent,
);

router.use("/", membershipRequestsRoutes);

export default router;
