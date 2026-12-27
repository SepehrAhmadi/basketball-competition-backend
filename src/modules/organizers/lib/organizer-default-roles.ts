import type { Prisma } from "../../../prisma/generated/prisma/client.ts";
import {
  expandOrganizerPermissions,
  type OrganizerPermission,
} from "../../../shared/permissions/organizer.permissions.ts";

export interface DefaultOrganizerRolePreset {
  readonly name: string;
  readonly description: string;
  readonly permissions: readonly OrganizerPermission[];
}

// Four editable starter roles seeded automatically inside the createOrganizer
// transaction. Organizers are free to rename, edit, or delete any of them.
export const DEFAULT_ORGANIZER_ROLES: readonly DefaultOrganizerRolePreset[] = [
  {
    name: "مدیر لیگ",
    description:
      "مدیریت کامل فصل‌ها، حدنصاب‌های سنی، لیگ‌ها، ثبت‌نام تیم‌ها، گروه‌ها، بازی‌ها، براکت و گزارش‌ها",
    permissions: [
      "seasons.create",
      "seasons.update",
      "seasons.delete",
      "age-category-cutoffs.create",
      "age-category-cutoffs.update",
      "age-category-cutoffs.delete",
      "league-series.create",
      "league-series.update",
      "league-series.delete",
      "leagues.create",
      "leagues.update",
      "leagues.delete",
      "leagues.publish",
      "league-teams.create",
      "league-teams.delete",
      "league-registrations.review",
      "league-roster.create",
      "league-roster.delete",
      "groups.create",
      "groups.update",
      "groups.delete",
      "games.create",
      "games.update",
      "games.result",
      "games.delete",
      "brackets.create",
      "brackets.update",
      "brackets.delete",
      "reports.view",
      "reports.audit.view",
    ],
  },
  {
    name: "مسئول ثبت‌نام",
    description:
      "مدیریت دعوت و ثبت‌نام تیم‌ها، بررسی درخواست‌های ثبت‌نام و راستر تیم‌ها در لیگ",
    permissions: [
      "age-category-cutoffs.view",
      "league-teams.create",
      "league-teams.delete",
      "league-registrations.review",
      "league-roster.create",
      "league-roster.delete",
    ],
  },
  {
    name: "آمارگیر زنده",
    description: "ثبت نتیجه و آمار زنده مسابقات در اسکورشیت",
    permissions: ["games.result"],
  },
  {
    name: "ناظر",
    description: "مشاهده فقط‌خواندنی کل اطلاعات مسابقات، تیم‌ها و گزارش‌ها",
    permissions: [
      "organizer.settings.view",
      "seasons.view",
      "age-category-cutoffs.view",
      "league-series.view",
      "leagues.view",
      "league-teams.view",
      "league-registrations.view",
      "league-roster.view",
      "competition.view",
      "groups.view",
      "games.view",
      "brackets.view",
      "reports.view",
      "reports.audit.view",
    ],
  },
] as const;

export async function seedDefaultOrganizerRoles(
  tx: Prisma.TransactionClient,
  organizerId: number,
) {
  for (const preset of DEFAULT_ORGANIZER_ROLES) {
    const expanded = expandOrganizerPermissions(preset.permissions);
    await tx.organizerRole.create({
      data: {
        organizerId,
        name: preset.name,
        description: preset.description,
        permissions: {
          create: expanded.map((permission) => ({ permission })),
        },
      },
    });
  }
}
