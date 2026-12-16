import { z } from "zod";
import { registry } from "../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../swagger/helpers.ts";
import { advisorySchema } from "../../../swagger/advisory.docs.ts";
import { paginatedResponseSchema } from "../../../shared/schemas.validation.ts";
import {
  createRequestSchema,
  incomingRequestsQuerySchema,
  MEMBERSHIP_REQUEST_STATUS_VALUES,
  rejectRequestSchema,
  requestIdParamSchema,
  sentRequestsQuerySchema,
} from "./membership-requests.validation.ts";

const membershipRequestItemSchema = z
  .object({
    id: z.number().int(),
    kind: z.enum(["TEAM_INVITE"]),
    status: z.enum(MEMBERSHIP_REQUEST_STATUS_VALUES),
    role: z.enum(["COACH", "PLAYER"]),
    jerseyNumber: z.number().int().nullable(),
    isHeadCoach: z.boolean(),
    note: z.string().nullable(),
    responseNote: z.string().nullable(),
    expiresAt: z.string().nullable(),
    remainingDays: z.number().int().nullable(),
    respondedAt: z.string().nullable(),
    resultingMemberId: z.number().int().nullable(),
    createdAt: z.string(),
    updatedAt: z.string(),
    organization: z.object({
      id: z.number().int(),
      name: z.string(),
      logoUrl: z.string().nullable(),
    }),
    team: z.object({
      id: z.number().int(),
      name: z.string(),
      logoUrl: z.string().nullable(),
      ageCategory: z
        .object({ id: z.number().int(), name: z.string() })
        .nullable(),
    }),
    season: z.object({
      id: z.number().int(),
      name: z.string(),
      isEditable: z.boolean(),
    }),
    targetUser: z.object({
      id: z.number().int(),
      fullName: z.string(),
      phone: z.string().nullable(),
      avatarUrl: z.string().nullable(),
    }),
    requestedBy: z.object({
      id: z.number().int(),
      fullName: z.string(),
      avatarUrl: z.string().nullable(),
      role: z.enum(["MANAGER", "HEAD_COACH", "COACH"]).nullable(),
    }),
    respondedBy: z
      .object({ id: z.number().int(), fullName: z.string() })
      .nullable(),
    otherSeasonTeams: z.array(
      z.object({ id: z.number().int(), name: z.string() }),
    ),
    advisories: z.array(advisorySchema),
    can: z.object({
      accept: z.boolean(),
      reject: z.boolean(),
      cancel: z.boolean(),
    }),
  })
  .openapi("MembershipRequestItem");

const createRequestResponseDataSchema = z.union([
  z.object({
    mode: z.literal("REQUEST"),
    request: membershipRequestItemSchema,
  }),
  z.object({
    mode: z.literal("DIRECT"),
    member: z.object({ id: z.number().int() }).passthrough(),
  }),
]);

const incomingListDataSchema = paginatedResponseSchema(
  membershipRequestItemSchema,
).extend({
  pendingCount: z.number().int(),
});

const sentListDataSchema = paginatedResponseSchema(membershipRequestItemSchema);

const summaryDataSchema = z.object({
  incomingPendingCount: z.number().int(),
});

const acceptDataSchema = z.object({
  request: membershipRequestItemSchema,
  member: z.object({ id: z.number().int() }).passthrough(),
  jerseyCleared: z.boolean(),
});

const TAG = "Membership Requests";
const unauthorized = errorResponseSchema(401, "Unauthorized");
const forbidden = errorResponseSchema(403, "Forbidden");
const notFound = errorResponseSchema(404, "NotFound");
const conflict = errorResponseSchema(409, "Conflict");

registry.registerPath({
  method: "post",
  path: "/requests",
  tags: [TAG],
  summary: "ارسال درخواست عضویت در تیم (یا عضویت مستقیم مدیر سازمان برای خودش)",
  security: [{ bearerAuth: [] }],
  request: {
    body: {
      content: { "application/json": { schema: createRequestSchema } },
    },
  },
  responses: {
    201: {
      description: "درخواست ایجاد شد یا عضویت مستقیم ثبت شد",
      content: {
        "application/json": {
          schema: successResponseSchema(createRequestResponseDataSchema),
        },
      },
    },
    401: { description: "عدم احراز هویت", content: { "application/json": { schema: unauthorized } } },
    403: { description: "عدم دسترسی", content: { "application/json": { schema: forbidden } } },
    404: { description: "تیم/فصل/کاربر یافت نشد", content: { "application/json": { schema: notFound } } },
    409: { description: "تداخل یا بسته بودن فصل", content: { "application/json": { schema: conflict } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/requests/incoming",
  tags: [TAG],
  summary: "دریافت لیست درخواست‌های عضویت دریافتی کاربر",
  security: [{ bearerAuth: [] }],
  request: { query: incomingRequestsQuerySchema },
  responses: {
    200: {
      description: "لیست درخواست‌های دریافتی",
      content: {
        "application/json": {
          schema: successResponseSchema(incomingListDataSchema),
        },
      },
    },
    401: { description: "عدم احراز هویت", content: { "application/json": { schema: unauthorized } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/requests/sent",
  tags: [TAG],
  summary: "دریافت لیست درخواست‌های عضویت ارسالی (شخصی / سازمان / تیم)",
  security: [{ bearerAuth: [] }],
  request: { query: sentRequestsQuerySchema },
  responses: {
    200: {
      description: "لیست درخواست‌های ارسالی",
      content: {
        "application/json": {
          schema: successResponseSchema(sentListDataSchema),
        },
      },
    },
    401: { description: "عدم احراز هویت", content: { "application/json": { schema: unauthorized } } },
    403: { description: "عدم دسترسی", content: { "application/json": { schema: forbidden } } },
    404: { description: "تیم یافت نشد", content: { "application/json": { schema: notFound } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/requests/summary",
  tags: [TAG],
  summary: "خلاصه تعداد درخواست‌های در انتظار کاربر",
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: "تعداد درخواست‌های دریافتی در انتظار",
      content: {
        "application/json": {
          schema: successResponseSchema(summaryDataSchema),
        },
      },
    },
    401: { description: "عدم احراز هویت", content: { "application/json": { schema: unauthorized } } },
  },
});

registry.registerPath({
  method: "post",
  path: "/requests/{requestId}/accept",
  tags: [TAG],
  summary: "پذیرفتن درخواست عضویت در تیم",
  security: [{ bearerAuth: [] }],
  request: { params: requestIdParamSchema },
  responses: {
    200: {
      description: "درخواست پذیرفته شد",
      content: {
        "application/json": {
          schema: successResponseSchema(acceptDataSchema),
        },
      },
    },
    401: { description: "عدم احراز هویت", content: { "application/json": { schema: unauthorized } } },
    403: { description: "عدم دسترسی", content: { "application/json": { schema: forbidden } } },
    404: { description: "درخواست یافت نشد", content: { "application/json": { schema: notFound } } },
    409: { description: "وضعیت نامعتبر یا منقضی شده", content: { "application/json": { schema: conflict } } },
  },
});

registry.registerPath({
  method: "post",
  path: "/requests/{requestId}/reject",
  tags: [TAG],
  summary: "رد کردن درخواست عضویت در تیم",
  security: [{ bearerAuth: [] }],
  request: {
    params: requestIdParamSchema,
    body: {
      required: false,
      content: { "application/json": { schema: rejectRequestSchema } },
    },
  },
  responses: {
    200: {
      description: "درخواست رد شد",
      content: {
        "application/json": {
          schema: successResponseSchema(membershipRequestItemSchema),
        },
      },
    },
    401: { description: "عدم احراز هویت", content: { "application/json": { schema: unauthorized } } },
    403: { description: "عدم دسترسی", content: { "application/json": { schema: forbidden } } },
    404: { description: "درخواست یافت نشد", content: { "application/json": { schema: notFound } } },
    409: { description: "وضعیت نامعتبر یا منقضی شده", content: { "application/json": { schema: conflict } } },
  },
});

registry.registerPath({
  method: "post",
  path: "/requests/{requestId}/cancel",
  tags: [TAG],
  summary: "لغو درخواست عضویت در انتظار",
  security: [{ bearerAuth: [] }],
  request: { params: requestIdParamSchema },
  responses: {
    200: {
      description: "درخواست لغو شد",
      content: {
        "application/json": {
          schema: successResponseSchema(membershipRequestItemSchema),
        },
      },
    },
    401: { description: "عدم احراز هویت", content: { "application/json": { schema: unauthorized } } },
    403: { description: "عدم دسترسی", content: { "application/json": { schema: forbidden } } },
    404: { description: "درخواست یافت نشد", content: { "application/json": { schema: notFound } } },
    409: { description: "وضعیت نامعتبر یا منقضی شده", content: { "application/json": { schema: conflict } } },
  },
});
