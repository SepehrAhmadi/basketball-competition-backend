import { Router } from "express";
import validate from "../../../middleware/validate.ts";
import verifyJWT from "../../../middleware/auth/verifyJWT.middleware.ts";
import {
  authIpLimiter,
  authOtpRequestLimiter,
  authOtpVerifyLimiter,
  authRefreshLimiter,
  authRegisterLimiter,
  authStrictLimiter,
  writeActionLimiter,
} from "../../../middleware/rateLimit.middleware.ts";
import authValidation from "./auth.validation.ts";
import authController from "./auth.controller.ts";

const router = Router();

router.post(
  "/register",
  authRegisterLimiter,
  validate(authValidation.registerSchema),
  authController.register
);
router.post(
  "/login",
  authIpLimiter,
  authStrictLimiter,
  validate(authValidation.loginSchema),
  authController.login
);
router.post(
  "/admin/login",
  authIpLimiter,
  authStrictLimiter,
  validate(authValidation.loginSchema),
  authController.adminLogin
);
router.post(
  "/otp/request",
  authIpLimiter,
  authOtpRequestLimiter,
  validate(authValidation.requestOtpSchema),
  authController.requestOtp
);
router.post(
  "/otp/verify",
  authIpLimiter,
  authOtpVerifyLimiter,
  validate(authValidation.verifyOtpSchema),
  authController.verifyOtp
);
router.post(
  "/login/otp",
  authIpLimiter,
  authOtpVerifyLimiter,
  validate(authValidation.loginWithOtpSchema),
  authController.loginWithOtp
);
router.post(
  "/admin/login/otp",
  authIpLimiter,
  authOtpVerifyLimiter,
  validate(authValidation.loginWithOtpSchema),
  authController.adminLoginWithOtp
);
router.post(
  "/reset-password",
  authIpLimiter,
  authOtpVerifyLimiter,
  validate(authValidation.resetPasswordSchema),
  authController.resetPassword
);
router.post(
  "/refresh-token",
  authRefreshLimiter,
  authController.refreshToken
);
router.post(
  "/logout",
  authController.logout
);
router.post(
  "/logout-all",
  verifyJWT,
  writeActionLimiter,
  authController.logoutAll
);
router.get(
  "/sessions",
  verifyJWT,
  authController.listSessions
);
router.delete(
  "/sessions/:sessionId",
  verifyJWT,
  writeActionLimiter,
  validate(authValidation.sessionIdParamSchema, "params"),
  authController.revokeSession
);
router.delete(
  "/account",
  verifyJWT,
  authController.deleteAccount
);

export default router;
