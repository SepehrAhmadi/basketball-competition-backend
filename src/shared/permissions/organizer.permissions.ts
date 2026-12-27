import { createPermissionHelpers } from "./helpers.ts";

// Tenant-scoped organizer permission catalog (Pure Multi-Role RBAC).
// Contains zero global permissions on Users, Organizations, Teams, Club Roster,
// or Platform AgeCategories.
export const ORGANIZER_PERMISSION_CATALOG = [
  {
    title: "تنظیمات برگزارکننده",
    permissions: [
      { code: "organizer.settings.view", label: "مشاهده پروفایل و تنظیمات برگزارکننده" },
      { code: "organizer.settings.update", label: "ویرایش پروفایل، لوگو و تنظیمات برگزارکننده" },
    ],
  },
  {
    title: "نقش‌ها",
    permissions: [
      { code: "organizer.roles.view", label: "مشاهده نقش‌ها و سطوح دسترسی" },
      { code: "organizer.roles.manage", label: "ایجاد، ویرایش و حذف نقش‌ها" },
    ],
  },
  {
    title: "همکاران",
    permissions: [
      { code: "organizer.members.view", label: "مشاهده همکاران و دعوت‌نامه‌ها" },
      { code: "organizer.members.manage", label: "دعوت، تعلیق، حذف و تخصیص نقش به همکاران" },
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
    title: "حدنصاب‌های سنی",
    permissions: [
      { code: "age-category-cutoffs.view", label: "مشاهده حدنصاب‌های سنی" },
      { code: "age-category-cutoffs.create", label: "ایجاد حدنصاب سنی" },
      { code: "age-category-cutoffs.update", label: "ویرایش حدنصاب سنی" },
      { code: "age-category-cutoffs.delete", label: "حذف حدنصاب سنی" },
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
      { code: "leagues.publish", label: "ارسال دوره‌ی لیگ برای انتشار" },
    ],
  },
  {
    title: "ثبت‌نام تیم در لیگ",
    permissions: [
      { code: "league-teams.view", label: "مشاهده تیم‌های لیگ" },
      { code: "league-teams.create", label: "دعوت یا ثبت تیم در لیگ" },
      { code: "league-teams.delete", label: "حذف تیم از لیگ" },
    ],
  },
  {
    title: "درخواست‌های ثبت‌نام",
    permissions: [
      { code: "league-registrations.view", label: "مشاهده درخواست‌ها و دعوت‌های ثبت‌نام" },
      {
        code: "league-registrations.review",
        label: "بررسی (تایید/رد) درخواست‌ها و لغو دعوت‌های ثبت‌نام",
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
      { code: "games.result", label: "ثبت نتیجه و اسکورشیت زنده" },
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
      { code: "reports.view", label: "مشاهده داشبورد و گزارش‌ها" },
      { code: "reports.audit.view", label: "مشاهده گزارش عملیاتی و سلامت داده‌ها" },
    ],
  },
  {
    title: "صورت‌حساب و پکیج‌ها",
    permissions: [
      { code: "billing.view", label: "مشاهده پکیج‌ها، اشتراک و فاکتورها" },
      { code: "billing.manage", label: "خرید و ارتقای پکیج و مدیریت پرداخت" },
    ],
  },
] as const;

export type OrganizerPermission =
  (typeof ORGANIZER_PERMISSION_CATALOG)[number]["permissions"][number]["code"];

export const ORGANIZER_PERMISSION_CODES: readonly [
  OrganizerPermission,
  ...OrganizerPermission[],
] = ORGANIZER_PERMISSION_CATALOG.flatMap((group) =>
  group.permissions.map((p) => p.code),
) as unknown as readonly [OrganizerPermission, ...OrganizerPermission[]];

const ORGANIZER_CROSS_RESOURCE_DEPENDENCIES: Readonly<
  Record<string, readonly OrganizerPermission[]>
> = {
  "organizer.members.manage": ["organizer.roles.view"],
  "age-category-cutoffs.view": ["seasons.view"],
  "leagues.create": ["seasons.view", "league-series.view", "age-category-cutoffs.view"],
  "leagues.update": ["seasons.view", "league-series.view", "age-category-cutoffs.view"],
  "league-teams.view": ["leagues.view"],
  "league-registrations.view": ["leagues.view", "league-teams.view"],
  "league-roster.view": ["league-teams.view"],
  "competition.view": ["leagues.view"],
  "groups.view": ["competition.view", "leagues.view", "league-teams.view"],
  "games.view": ["competition.view", "leagues.view", "league-teams.view", "groups.view"],
  "games.result": ["league-roster.view"],
  "brackets.view": ["competition.view", "leagues.view", "league-teams.view", "groups.view"],
};

const organizerPermissionHelpers = createPermissionHelpers<OrganizerPermission>(
  ORGANIZER_PERMISSION_CATALOG,
  ORGANIZER_PERMISSION_CODES,
  ORGANIZER_CROSS_RESOURCE_DEPENDENCIES,
);

export const getOrganizerDirectRequirements =
  organizerPermissionHelpers.getDirectRequirements;
export const expandOrganizerPermissions = organizerPermissionHelpers.expand;
export const listOrganizerPermissionCatalog =
  organizerPermissionHelpers.serializeCatalog;
