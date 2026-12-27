import { createPermissionHelpers } from "./helpers.ts";

// Internal platform ops permission catalog (Pure Multi-Role RBAC — /api/v1/ops/*).
export const PLATFORM_PERMISSION_CATALOG = [
  {
    title: "برگزارکننده‌ها (KYC و نظارت)",
    permissions: [
      { code: "ops.organizers.view", label: "مشاهده برگزارکننده‌ها" },
      { code: "ops.organizers.verify", label: "احراز هویت، تیک رسمی و تایید خودکار لیگ" },
      { code: "ops.organizers.suspend", label: "تعلیق یا فعال‌سازی برگزارکننده" },
    ],
  },
  {
    title: "تایید انتشار لیگ‌ها",
    permissions: [
      { code: "ops.leagues.view", label: "مشاهده صف و جزئیات دوره‌های لیگ" },
      { code: "ops.leagues.review", label: "تایید، درخواست اصلاح یا رد انتشار لیگ" },
    ],
  },
  {
    title: "رده‌های سنی استاندارد پلتفرم",
    permissions: [
      { code: "age-categories.view", label: "مشاهده رده‌های سنی" },
      { code: "age-categories.create", label: "ایجاد رده سنی" },
      { code: "age-categories.update", label: "ویرایش رده سنی" },
      { code: "age-categories.delete", label: "حذف رده سنی" },
    ],
  },
  {
    title: "نظارت کاربران",
    permissions: [
      { code: "users.view", label: "مشاهده کاربران" },
      { code: "users.create", label: "ایجاد کاربر" },
      { code: "users.update", label: "ویرایش کاربر" },
      { code: "users.delete", label: "حذف کاربر" },
      { code: "users.restore", label: "بازیابی کاربر" },
      { code: "users.reset_password", label: "بازنشانی رمز عبور" },
    ],
  },
  {
    title: "نظارت باشگاه‌ها (سازمان‌ها)",
    permissions: [
      { code: "organizations.view", label: "مشاهده باشگاه‌ها" },
      { code: "organizations.create", label: "ایجاد باشگاه" },
      { code: "organizations.update", label: "ویرایش باشگاه" },
      { code: "organizations.delete", label: "حذف باشگاه" },
      { code: "organizations.restore", label: "بازیابی باشگاه" },
    ],
  },
  {
    title: "نظارت تیم‌ها",
    permissions: [
      { code: "teams.view", label: "مشاهده تیم‌ها" },
      { code: "teams.create", label: "ایجاد تیم" },
      { code: "teams.update", label: "ویرایش تیم" },
      { code: "teams.delete", label: "حذف تیم" },
      { code: "teams.restore", label: "بازیابی تیم" },
    ],
  },
  {
    title: "نظارت راستر باشگاه‌ها",
    permissions: [
      { code: "roster.view", label: "مشاهده راستر باشگاه‌ها" },
      { code: "roster.create", label: "افزودن عضو راستر" },
      { code: "roster.update", label: "ویرایش عضو راستر" },
      { code: "roster.delete", label: "حذف عضو راستر" },
    ],
  },
  {
    title: "پکیج‌ها و مالی پلتفرم",
    permissions: [
      { code: "ops.packages.view", label: "مشاهده پکیج‌ها و تعرفه‌ها" },
      { code: "ops.packages.manage", label: "مدیریت پکیج‌ها و تخصیص دستی لایسنس" },
      { code: "ops.billing.view", label: "مشاهده سفارش‌ها، فاکتورها و تراکنش‌ها" },
      { code: "ops.billing.manage", label: "تایید پرداخت‌های دستی و مدیریت کدهای تخفیف" },
    ],
  },
  {
    title: "داشبورد و گزارش‌های پلتفرم",
    permissions: [
      { code: "ops.dashboard.view", label: "مشاهده داشبورد KPI کل پلتفرم" },
      { code: "ops.reports.view", label: "مشاهده گزارش‌های کلان پلتفرم" },
    ],
  },
  {
    title: "ممیزی امنیتی و پشتیبانی",
    permissions: [
      { code: "ops.audit.view", label: "مشاهده لاگ ممیزی امنیتی (AuditLog)" },
      { code: "ops.impersonate", label: "ورود پشتیبانی به پنل برگزارکننده" },
    ],
  },
  {
    title: "نقش‌ها و تیم داخلی پلتفرم",
    permissions: [
      { code: "ops.roles.view", label: "مشاهده نقش‌های تیم پلتفرم" },
      { code: "ops.roles.manage", label: "مدیریت نقش‌های تیم پلتفرم" },
      { code: "ops.admins.view", label: "مشاهده اعضای تیم داخلی پلتفرم" },
      { code: "ops.admins.manage", label: "مدیریت اعضای تیم داخلی پلتفرم" },
    ],
  },
] as const;

export type PlatformPermission =
  (typeof PLATFORM_PERMISSION_CATALOG)[number]["permissions"][number]["code"];

export const PLATFORM_PERMISSION_CODES: readonly [
  PlatformPermission,
  ...PlatformPermission[],
] = PLATFORM_PERMISSION_CATALOG.flatMap((group) =>
  group.permissions.map((p) => p.code),
) as unknown as readonly [PlatformPermission, ...PlatformPermission[]];

const PLATFORM_CROSS_RESOURCE_DEPENDENCIES: Readonly<
  Record<string, readonly PlatformPermission[]>
> = {
  "roster.view": ["teams.view"],
  "ops.impersonate": ["ops.organizers.view"],
  "ops.admins.manage": ["ops.roles.view"],
  "ops.leagues.review": ["ops.organizers.view"],
};

const platformPermissionHelpers = createPermissionHelpers<PlatformPermission>(
  PLATFORM_PERMISSION_CATALOG,
  PLATFORM_PERMISSION_CODES,
  PLATFORM_CROSS_RESOURCE_DEPENDENCIES,
);

export const getPlatformDirectRequirements =
  platformPermissionHelpers.getDirectRequirements;
export const expandPlatformPermissions = platformPermissionHelpers.expand;
export const listPlatformPermissionCatalog =
  platformPermissionHelpers.serializeCatalog;
