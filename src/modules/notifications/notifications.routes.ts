import { Router } from "express";
import verifyJWT from "../../middleware/auth/verifyJWT.middleware.ts";
import validate from "../../middleware/validate.ts";
import notificationsValidation from "./notifications.validation.ts";
import notificationsController from "./notifications.controller.ts";

const router = Router();

router.use(verifyJWT);

router.get(
  "/",
  validate(notificationsValidation.listNotificationsQuerySchema, "query"),
  notificationsController.list,
);

router.get("/unread-count", notificationsController.unreadCount);

router.patch("/read-all", notificationsController.markAllRead);

router.patch(
  "/:id/read",
  validate(notificationsValidation.notificationIdParamSchema, "params"),
  notificationsController.markRead,
);

export default router;
