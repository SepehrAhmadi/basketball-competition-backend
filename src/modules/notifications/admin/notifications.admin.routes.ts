import { Router } from "express";
import verifyJWT from "../../../middleware/auth/verifyJWT.middleware.ts";
import verifyAdminLevel from "../../../middleware/auth/verifyAdminLevel.middleware.ts";
import validate from "../../../middleware/validate.ts";
import notificationsValidation from "../notifications.validation.ts";
import notificationsAdminController from "./notifications.admin.controller.ts";

const router = Router();

router.use(verifyJWT);
router.use(verifyAdminLevel("ADMIN", "SUPER_ADMIN"));

router.get(
  "/",
  validate(notificationsValidation.listNotificationsQuerySchema, "query"),
  notificationsAdminController.list,
);

router.get("/unread-count", notificationsAdminController.unreadCount);

router.patch("/read-all", notificationsAdminController.markAllRead);

router.patch(
  "/:id/read",
  validate(notificationsValidation.notificationIdParamSchema, "params"),
  notificationsAdminController.markRead,
);

export default router;
