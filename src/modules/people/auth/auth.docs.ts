import { z } from "zod";
import { messages } from "../../../language/message.ts";
import { registry } from "../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../swagger/helpers.ts";
import {
  registerSchema,
  loginSchema,
  requestOtpSchema,
  verifyOtpSchema,
  loginWithOtpSchema,
  resetPasswordSchema,
  sessionIdParamSchema,
} from "./auth.validation.ts";

// ---- response models ----
const roleEnum = z.enum(["COACH", "PLAYER", "REFEREE"]).openapi("Role");

const adminLevelEnum = z.enum(["ADMIN", "SUPER_ADMIN"]).nullable().openapi("AdminLevel");

const userInfoSchema = z
  .object({
    id: z.number().openapi({ example: 10 }),
    fullName: z.string().openapi({ example: "Ali Rezaei" }),
    roles: z.array(roleEnum).openapi({ example: ["PLAYER"] }),
    adminLevel: adminLevelEnum.openapi({ example: "ADMIN" }),
    permissions: z.array(z.string()).openapi({ example: ["teams.create"] }),
  })
  .openapi("UserInfo");

const createdUserSchema = z.object({
  id: z.number().openapi({ example: 10 }),
});

const accessTokenDataSchema = z.object({
  accessToken: z.string().openapi({
    example: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOjEwfQ.x",
  }),
});

const loginDataSchema = z.object({
  accessToken: z.string().openapi({
    example: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOjEwfQ.x",
  }),
  user: userInfoSchema,
});

const sessionItemSchema = z
  .object({
    id: z.number().openapi({ example: 12 }),
    deviceLabel: z.string().openapi({ example: "Chrome روی Windows" }),
    userAgent: z.string().nullable().openapi({ example: "Mozilla/5.0 ..." }),
    ipAddress: z.string().nullable().openapi({ example: "127.0.0.1" }),
    createdAt: z.string().datetime(),
    lastUsedAt: z.string().datetime(),
    expiresAt: z.string().datetime(),
    isCurrent: z.boolean().openapi({ example: true }),
  })
  .openapi("UserSessionItem");

const sessionsListDataSchema = z.object({
  items: z.array(sessionItemSchema),
});

const logoutAllDataSchema = z.object({
  revokedCount: z.number().openapi({ example: 3 }),
});

const otpRequestDataSchema = z.object({
  expiresInSeconds: z.number().openapi({ example: 60 }),
  resendAvailableInSeconds: z.number().openapi({ example: 60 }),
});

const otpVerifyDataSchema = z.object({
  otpVerificationToken: z.string().openapi({ example: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..." }),
  expiresInSeconds: z.number().openapi({ example: 600 }),
});

const revokeSessionDataSchema = z.object({
  revokedCurrent: z.boolean().openapi({ example: false }),
});

const unauthorizedError = errorResponseSchema(401, "Unauthorized");
const forbiddenError = errorResponseSchema(403, "Forbidden");
const notFoundSessionError = errorResponseSchema(
  404,
  messages.error.auth.sessionNotFound,
);

// ---- path registrations ----
registry.registerPath({
  method: "post",
  path: "/auth/register",
  tags: ["Auth"],
  summary: "Self-register a new account",
  description:
    "Creates a user account with optional domain roles (COACH, PLAYER, REFEREE), or none. Returns the new user's id.",
  security: [],
  request: {
    body: { content: { "application/json": { schema: registerSchema } } },
  },
  responses: {
    "201": {
      description: "Account created",
      content: {
        "application/json": {
          schema: successResponseSchema(createdUserSchema, {
            statusCode: 201,
            messageExample: messages.success.auth.accountCreated,
          }),
        },
      },
    },
    "400": {
      description: "Validation error",
      content: {
        "application/json": {
          schema: errorResponseSchema(
            400,
            `password: ${messages.error.auth.passwordMinLength}`,
          ),
        },
      },
    },
    "409": {
      description: "Phone number, email, or national ID already registered",
      content: {
        "application/json": {
          schema: errorResponseSchema(
            409,
            messages.error.auth.phoneInUse,
          ),
        },
      },
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/auth/login",
  tags: ["Auth"],
  summary: "Log in",
  description:
    "Authenticates with phone/email + password. Sets the refresh token as an httpOnly cookie (`jwt`) and returns an access token.",
  security: [],
  request: {
    body: { content: { "application/json": { schema: loginSchema } } },
  },
  responses: {
    "200": {
      description: "Logged in",
      content: {
        "application/json": {
          schema: successResponseSchema(loginDataSchema, {
            messageExample: messages.success.auth.loginSuccessful,
          }),
        },
      },
    },
    "400": {
      description: "Validation error",
      content: {
        "application/json": {
          schema: errorResponseSchema(
            400,
            `identifier: ${messages.error.auth.identifierRequired}`,
          ),
        },
      },
    },
    "401": {
      description: "Invalid credentials",
      content: {
        "application/json": {
          schema: errorResponseSchema(
            401,
            messages.error.auth.invalidCredentials,
          ),
        },
      },
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/auth/admin/login",
  tags: ["Auth"],
  summary: "Log in to the admin panel",
  description:
    "Same credentials as /auth/login but requires the ADMIN or SUPER_ADMIN role. Sets the refresh token as an httpOnly cookie (`jwt`).",
  security: [],
  request: {
    body: { content: { "application/json": { schema: loginSchema } } },
  },
  responses: {
    "200": {
      description: "Logged in",
      content: {
        "application/json": {
          schema: successResponseSchema(loginDataSchema, {
            messageExample: messages.success.auth.loginSuccessful,
          }),
        },
      },
    },
    "401": {
      description: "Invalid credentials",
      content: {
        "application/json": {
          schema: errorResponseSchema(
            401,
            messages.error.auth.invalidCredentials,
          ),
        },
      },
    },
    "403": {
      description: "Account is not allowed on the admin panel",
      content: {
        "application/json": {
          schema: errorResponseSchema(
            403,
            messages.error.auth.notAuthorizedAdminPanel,
          ),
        },
      },
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/auth/refresh-token",
  tags: ["Auth"],
  summary: "Refresh the access token",
  description:
    "Uses the httpOnly refresh-token cookie (`jwt`) set at login. Rotates the refresh token cookie (with a 15-second multi-tab grace window) and returns a new access token.",
  security: [],
  request: {},
  responses: {
    "200": {
      description: "New access token issued",
      content: {
        "application/json": {
          schema: successResponseSchema(accessTokenDataSchema, {
            messageExample: messages.success.auth.tokenRefreshed,
          }),
        },
      },
    },
    "401": {
      description: "No refresh token cookie",
      content: {
        "application/json": {
          schema: errorResponseSchema(
            401,
            messages.error.auth.refreshTokenNotFound,
          ),
        },
      },
    },
    "403": {
      description: "Invalid refresh token",
      content: {
        "application/json": {
          schema: errorResponseSchema(
            403,
            messages.error.auth.invalidRefreshToken,
          ),
        },
      },
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/auth/logout",
  tags: ["Auth"],
  summary: "Log out current device",
  description:
    "Revokes the current session matching the httpOnly refresh-token cookie and clears the cookie without affecting other active devices.",
  security: [],
  request: {},
  responses: {
    "200": {
      description: "Logged out",
      content: {
        "application/json": {
          schema: successResponseSchema(z.null(), {
            messageExample: messages.success.auth.loggedOut,
          }),
        },
      },
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/auth/logout-all",
  tags: ["Auth"],
  summary: "Log out from all devices",
  description:
    "Revokes all active sessions for the authenticated user, disconnects active sockets, and clears the current session cookie.",
  request: {},
  responses: {
    "200": {
      description: "Logged out from all devices",
      content: {
        "application/json": {
          schema: successResponseSchema(logoutAllDataSchema, {
            messageExample: messages.success.auth.loggedOutAll,
          }),
        },
      },
    },
    "401": {
      description: "Missing or invalid access token",
      content: {
        "application/json": { schema: unauthorizedError },
      },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/auth/sessions",
  tags: ["Auth"],
  summary: "List active sessions",
  description:
    "Returns all active, non-expired sessions for the authenticated user ordered by most recent activity.",
  request: {},
  responses: {
    "200": {
      description: "Active sessions fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(sessionsListDataSchema, {
            messageExample: messages.success.auth.sessionsFetched,
          }),
        },
      },
    },
    "401": {
      description: "Missing or invalid access token",
      content: {
        "application/json": { schema: unauthorizedError },
      },
    },
  },
});

registry.registerPath({
  method: "delete",
  path: "/auth/sessions/{sessionId}",
  tags: ["Auth"],
  summary: "Revoke a specific active session",
  description:
    "Revokes a single active session belonging to the authenticated user. Clears the refresh cookie if the current session was revoked.",
  request: {
    params: sessionIdParamSchema,
  },
  responses: {
    "200": {
      description: "Session revoked",
      content: {
        "application/json": {
          schema: successResponseSchema(revokeSessionDataSchema, {
            messageExample: messages.success.auth.sessionRevoked,
          }),
        },
      },
    },
    "401": {
      description: "Missing or invalid access token",
      content: {
        "application/json": { schema: unauthorizedError },
      },
    },
    "404": {
      description: "Active session not found",
      content: {
        "application/json": { schema: notFoundSessionError },
      },
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/auth/otp/request",
  tags: ["Auth"],
  summary: "Request a 6-digit SMS OTP code",
  description:
    "Issues and dispatches a 6-digit OTP code via the configured ISmsProvider (console, fixed, or sms). Checks phone availability for REGISTER and user existence/status/admin level for LOGIN, ADMIN_LOGIN, and RESET_PASSWORD.",
  security: [],
  request: {
    body: { content: { "application/json": { schema: requestOtpSchema } } },
  },
  responses: {
    "200": {
      description: "OTP sent",
      content: {
        "application/json": {
          schema: successResponseSchema(otpRequestDataSchema, {
            messageExample: messages.success.auth.otpSent,
          }),
        },
      },
    },
    "403": { description: "Account inactive or not authorized for admin panel", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "User not found", content: { "application/json": { schema: errorResponseSchema(404, messages.error.auth.userNotFound) } } },
    "409": { description: "Phone already in use", content: { "application/json": { schema: errorResponseSchema(409, messages.error.auth.phoneInUse) } } },
    "429": { description: "Cooldown or rate limit exceeded", content: { "application/json": { schema: errorResponseSchema(429, messages.error.auth.otpCooldownActive) } } },
  },
});

registry.registerPath({
  method: "post",
  path: "/auth/otp/verify",
  tags: ["Auth"],
  summary: "Verify OTP code for registration or password reset",
  description:
    "Verifies the 6-digit code for REGISTER or RESET_PASSWORD and returns a short-lived otpVerificationToken to submit with /auth/register or /auth/reset-password.",
  security: [],
  request: {
    body: { content: { "application/json": { schema: verifyOtpSchema } } },
  },
  responses: {
    "200": {
      description: "OTP verified",
      content: {
        "application/json": {
          schema: successResponseSchema(otpVerifyDataSchema, {
            messageExample: messages.success.auth.otpVerified,
          }),
        },
      },
    },
    "400": { description: "Invalid or expired OTP code", content: { "application/json": { schema: errorResponseSchema(400, messages.error.auth.otpInvalid) } } },
    "429": { description: "Too many failed attempts", content: { "application/json": { schema: errorResponseSchema(429, messages.error.auth.otpTooManyAttempts) } } },
  },
});

registry.registerPath({
  method: "post",
  path: "/auth/login/otp",
  tags: ["Auth"],
  summary: "Login with phone and OTP code",
  description:
    "Consumes a valid LOGIN OTP code, marks phoneVerifiedAt if unset, creates a multi-device UserSession, and returns an access token + refresh cookie.",
  security: [],
  request: {
    body: { content: { "application/json": { schema: loginWithOtpSchema } } },
  },
  responses: {
    "200": {
      description: "Login successful",
      content: {
        "application/json": {
          schema: successResponseSchema(loginDataSchema, {
            messageExample: messages.success.auth.loginSuccessful,
          }),
        },
      },
    },
    "400": { description: "Invalid or expired OTP code", content: { "application/json": { schema: errorResponseSchema(400, messages.error.auth.otpInvalid) } } },
    "403": { description: "Account not active", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "User not found", content: { "application/json": { schema: errorResponseSchema(404, messages.error.auth.userNotFound) } } },
    "429": { description: "Too many failed attempts", content: { "application/json": { schema: errorResponseSchema(429, messages.error.auth.otpTooManyAttempts) } } },
  },
});

registry.registerPath({
  method: "post",
  path: "/auth/admin/login/otp",
  tags: ["Auth"],
  summary: "Admin login with phone and OTP code",
  description:
    "Same as /auth/login/otp but enforces ADMIN/SUPER_ADMIN access before consuming OTP or issuing tokens.",
  security: [],
  request: {
    body: { content: { "application/json": { schema: loginWithOtpSchema } } },
  },
  responses: {
    "200": {
      description: "Login successful",
      content: {
        "application/json": {
          schema: successResponseSchema(loginDataSchema, {
            messageExample: messages.success.auth.loginSuccessful,
          }),
        },
      },
    },
    "400": { description: "Invalid or expired OTP code", content: { "application/json": { schema: errorResponseSchema(400, messages.error.auth.otpInvalid) } } },
    "403": { description: "Not authorized for admin panel", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "User not found", content: { "application/json": { schema: errorResponseSchema(404, messages.error.auth.userNotFound) } } },
  },
});

registry.registerPath({
  method: "post",
  path: "/auth/reset-password",
  tags: ["Auth"],
  summary: "Reset forgotten password using verified OTP token",
  description:
    "Atomically consumes the RESET_PASSWORD otpVerificationToken, updates passwordHash, sets phoneVerifiedAt if unset, revokes all active UserSessions, and disconnects user sockets.",
  security: [],
  request: {
    body: { content: { "application/json": { schema: resetPasswordSchema } } },
  },
  responses: {
    "200": {
      description: "Password reset successful",
      content: {
        "application/json": {
          schema: successResponseSchema(z.null(), {
            messageExample: messages.success.auth.passwordReset,
          }),
        },
      },
    },
    "400": { description: "Invalid or expired OTP verification token", content: { "application/json": { schema: errorResponseSchema(400, messages.error.auth.otpVerificationTokenInvalid) } } },
    "403": { description: "Account not active", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "User not found", content: { "application/json": { schema: errorResponseSchema(404, messages.error.auth.userNotFound) } } },
  },
});

registry.registerPath({
  method: "delete",
  path: "/auth/account",
  tags: ["Auth"],
  summary: "Delete own account",
  description:
    "Soft-deletes the authenticated account (status becomes DELETED) and clears the session cookie.",
  request: {},
  responses: {
    "200": {
      description: "Account deleted",
      content: {
        "application/json": {
          schema: successResponseSchema(z.null(), {
            messageExample: messages.success.auth.accountDeleted,
          }),
        },
      },
    },
    "401": {
      description: "Missing or invalid access token",
      content: {
        "application/json": { schema: unauthorizedError },
      },
    },
  },
});
