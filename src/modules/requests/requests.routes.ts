import { Router } from "express";
import validate from "../../middleware/validate.ts";
import verifyJWT from "../../middleware/auth/verifyJWT.middleware.ts";
import { attachActor } from "../../middleware/auth/attachActor.middleware.ts";
import membershipRequestsRoutes from "./membership/membership-requests.routes.ts";
import sentFeedValidation from "./sent-feed/sent-feed.validation.ts";
import sentFeedController from "./sent-feed/sent-feed.controller.ts";

const router = Router();

router.get(
  "/sent",
  verifyJWT,
  attachActor,
  validate(sentFeedValidation.sentFeedQuerySchema, "query"),
  sentFeedController.listSent,
);

router.use("/", membershipRequestsRoutes);

export default router;
