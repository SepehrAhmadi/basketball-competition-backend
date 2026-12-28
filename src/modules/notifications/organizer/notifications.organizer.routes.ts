import { Router } from "express";
import verifyJWT from "../../../middleware/auth/verifyJWT.middleware.ts";
import resolveOrganizerContext from "../../../middleware/auth/resolveOrganizerContext.middleware.ts";
import validate from "../../../middleware/validate.ts";
import notificationsValidation from "../notifications.validation.ts";
import notificationsOrganizerController from "./notifications.organizer.controller.ts";

const router = Router();

router.use(verifyJWT);
router.use(resolveOrganizerContext);

router.get(
  "/",
  validate(notificationsValidation.listNotificationsQuerySchema, "query"),
  notificationsOrganizerController.list,
);

router.get("/unread-count", notificationsOrganizerController.unreadCount);

router.patch("/read-all", notificationsOrganizerController.markAllRead);

router.patch(
  "/:id/read",
  validate(notificationsValidation.notificationIdParamSchema, "params"),
  notificationsOrganizerController.markRead,
);

export default router;
