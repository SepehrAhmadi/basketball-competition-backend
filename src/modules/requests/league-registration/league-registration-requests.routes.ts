import { Router } from "express";
import validate from "../../../middleware/validate.ts";
import verifyJWT from "../../../middleware/auth/verifyJWT.middleware.ts";
import { attachActor } from "../../../middleware/auth/attachActor.middleware.ts";
import { writeActionLimiter } from "../../../middleware/rateLimit.middleware.ts";
import validation from "./league-registration-requests.validation.ts";
import controller from "./league-registration-requests.controller.ts";

export const editionRegistrationRequestsRouter = Router({ mergeParams: true });

editionRegistrationRequestsRouter.use(verifyJWT);
editionRegistrationRequestsRouter.use(attachActor);

editionRegistrationRequestsRouter.post(
  "/",
  writeActionLimiter,
  validate(validation.editionIdParamSchema, "params"),
  validate(validation.createLeagueRegistrationRequestSchema),
  controller.create,
);

editionRegistrationRequestsRouter.get(
  "/my",
  validate(validation.editionIdParamSchema, "params"),
  controller.listMine,
);

editionRegistrationRequestsRouter.post(
  "/:requestId/cancel",
  writeActionLimiter,
  validate(validation.editionRegistrationRequestParamSchema, "params"),
  controller.cancel,
);

editionRegistrationRequestsRouter.post(
  "/:requestId/accept",
  writeActionLimiter,
  validate(validation.editionRegistrationRequestParamSchema, "params"),
  controller.accept,
);

editionRegistrationRequestsRouter.post(
  "/:requestId/reject",
  writeActionLimiter,
  validate(validation.editionRegistrationRequestParamSchema, "params"),
  validate(validation.rejectLeagueInviteSchema),
  controller.reject,
);

export const directRegistrationRequestsRouter = Router();

directRegistrationRequestsRouter.use(verifyJWT);
directRegistrationRequestsRouter.use(attachActor);

directRegistrationRequestsRouter.post(
  "/:requestId/cancel",
  writeActionLimiter,
  validate(validation.registrationRequestIdParamSchema, "params"),
  controller.cancel,
);

directRegistrationRequestsRouter.post(
  "/:requestId/accept",
  writeActionLimiter,
  validate(validation.registrationRequestIdParamSchema, "params"),
  controller.accept,
);

directRegistrationRequestsRouter.post(
  "/:requestId/reject",
  writeActionLimiter,
  validate(validation.registrationRequestIdParamSchema, "params"),
  validate(validation.rejectLeagueInviteSchema),
  controller.reject,
);
