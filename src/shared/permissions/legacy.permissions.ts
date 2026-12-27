import { createPermissionHelpers } from "./helpers.ts";

// Legacy admin permission catalog — preserved untouched until F5.8 so
// /api/v1/admin/* continues working without breaking changes.
export const PERMISSION_CATALOG = [
  {
    title: "کاربران",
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
    title: "سازمان‌ها",
    permissions: [
      { code: "organizations.view", label: "مشاهده سازمان‌ها" },
      { code: "organizations.create", label: "ایجاد سازمان" },
      { code: "organizations.update", label: "ویرایش سازمان" },
      { code: "organizations.delete", label: "حذف سازمان" },
      { code: "organizations.restore", label: "بازیابی سازمان" },
    ],
  },
  {
    title: "تیم‌ها",
    permissions: [
      { code: "teams.view", label: "مشاهده تیم‌ها" },
      { code: "teams.create", label: "ایجاد تیم" },
      { code: "teams.update", label: "ویرایش تیم" },
      { code: "teams.delete", label: "حذف تیم" },
      { code: "teams.restore", label: "بازیابی تیم" },
    ],
  },
  {
    title: "راستر",
    permissions: [
      { code: "roster.view", label: "مشاهده راستر" },
      { code: "roster.create", label: "افزودن عضو راستر" },
      { code: "roster.update", label: "ویرایش عضو راستر" },
      { code: "roster.delete", label: "حذف عضو راستر" },
    ],
  },
  {
    title: "فصل‌ها",
    permissions: [
      { code: "seasons.view", label: "مشاهده فصل‌ها" },
      { code: "seasons.create", label: "ایجاد فصل" },
      { code: "seasons.update", label: "ویرایش فصل" },
      { code: "seasons.delete", label: "حذف فصل" },
    ],
  },
  {
    title: "رده‌های سنی",
    permissions: [
      { code: "age-categories.view", label: "مشاهده رده‌های سنی" },
      { code: "age-categories.create", label: "ایجاد رده سنی" },
      { code: "age-categories.update", label: "ویرایش رده سنی" },
      { code: "age-categories.delete", label: "حذف رده سنی" },
    ],
  },
  {
    title: "لیگ‌ها (سری)",
    permissions: [
      { code: "league-series.view", label: "مشاهده لیگ‌ها" },
      { code: "league-series.create", label: "ایجاد لیگ" },
      { code: "league-series.update", label: "ویرایش لیگ" },
      { code: "league-series.delete", label: "حذف لیگ" },
    ],
  },
  {
    title: "دوره‌های لیگ",
    permissions: [
      { code: "leagues.view", label: "مشاهده دوره‌های لیگ" },
      { code: "leagues.create", label: "ایجاد دوره‌ی لیگ" },
      { code: "leagues.update", label: "ویرایش دوره‌ی لیگ" },
      { code: "leagues.delete", label: "حذف دوره‌ی لیگ" },
    ],
  },
  {
    title: "ثبت‌نام تیم در لیگ",
    permissions: [
      { code: "league-teams.view", label: "مشاهده تیم‌های لیگ" },
      { code: "league-teams.create", label: "ثبت‌نام تیم در لیگ" },
      { code: "league-teams.delete", label: "حذف تیم از لیگ" },
    ],
  },
  {
    title: "درخواست‌های ثبت‌نام",
    permissions: [
      { code: "league-registrations.view", label: "مشاهده درخواست‌های ثبت‌نام" },
      {
        code: "league-registrations.review",
        label: "بررسی (تایید/رد) درخواست‌های ثبت‌نام",
      },
    ],
  },
  {
    title: "راستر لیگ",
    permissions: [
      { code: "league-roster.view", label: "مشاهده راستر لیگ" },
      { code: "league-roster.create", label: "افزودن عضو به راستر لیگ" },
      { code: "league-roster.delete", label: "حذف عضو از راستر لیگ" },
    ],
  },
  {
    title: "مسابقات",
    permissions: [
      { code: "competition.view", label: "مشاهده صفحه‌ی مسابقات" },
    ],
  },
  {
    title: "گروه‌ها",
    permissions: [
      { code: "groups.view", label: "مشاهده گروه‌ها" },
      { code: "groups.create", label: "ایجاد گروه" },
      { code: "groups.update", label: "ویرایش گروه" },
      { code: "groups.delete", label: "حذف گروه" },
    ],
  },
  {
    title: "بازی‌ها",
    permissions: [
      { code: "games.view", label: "مشاهده بازی‌ها" },
      { code: "games.create", label: "ایجاد بازی" },
      { code: "games.update", label: "ویرایش بازی" },
      { code: "games.result", label: "ثبت نتیجه و آمار بازی" },
      { code: "games.delete", label: "حذف بازی" },
    ],
  },
  {
    title: "براکت",
    permissions: [
      { code: "brackets.view", label: "مشاهده براکت" },
      { code: "brackets.create", label: "ایجاد براکت" },
      { code: "brackets.update", label: "ویرایش براکت" },
      { code: "brackets.delete", label: "حذف براکت" },
    ],
  },
  {
    title: "گزارشات",
    permissions: [
      { code: "reports.view", label: "مشاهده گزارش‌ها" },
      { code: "reports.audit.view", label: "مشاهده گزارش عملیاتی و سلامت داده‌ها" },
    ],
  },
] as const;

export type Permission =
  (typeof PERMISSION_CATALOG)[number]["permissions"][number]["code"];

export const PERMISSION_CODES: readonly [Permission, ...Permission[]] =
  PERMISSION_CATALOG.flatMap((group) =>
    group.permissions.map((p) => p.code),
  ) as unknown as readonly [Permission, ...Permission[]];

const CROSS_RESOURCE_DEPENDENCIES: Readonly<Record<string, readonly Permission[]>> = {
  "roster.view": ["teams.view"],
  "league-teams.view": ["leagues.view"],
  "league-registrations.view": ["leagues.view", "league-teams.view"],
  "league-roster.view": ["league-teams.view"],
  "competition.view": ["leagues.view"],
  "groups.view": ["competition.view", "leagues.view", "league-teams.view"],
  "games.view": ["competition.view", "leagues.view", "league-teams.view", "groups.view"],
  "brackets.view": ["competition.view", "leagues.view", "league-teams.view", "groups.view"],
};

const legacyPermissionHelpers = createPermissionHelpers<Permission>(
  PERMISSION_CATALOG,
  PERMISSION_CODES,
  CROSS_RESOURCE_DEPENDENCIES,
);

export const getDirectRequirements =
  legacyPermissionHelpers.getDirectRequirements;
export const expandPermissions = legacyPermissionHelpers.expand;
