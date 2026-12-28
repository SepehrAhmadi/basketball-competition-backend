import type { Permission } from "../../../shared/permissions/legacy.permissions.ts";
import type { OrganizerPermission } from "../../../shared/permissions/organizer.permissions.ts";
import type {
  NotificationAction,
  NotificationChannelName,
} from "./notification.dispatcher.ts";

export interface AdminTemplateEntry<P = Record<string, never>> {
  readonly requiredPermission: Permission;
  readonly action: NotificationAction;
  readonly entityType: string;
  readonly render: (params: P) => { title: string; message: string };
}

export interface OrganizerTemplateEntry<P = Record<string, never>> {
  readonly requiredPermission: OrganizerPermission;
  readonly action: NotificationAction;
  readonly entityType: string;
  readonly render: (params: P) => { title: string; message: string };
}

export interface UserTemplateEntry<P = Record<string, never>> {
  readonly action: NotificationAction;
  readonly entityType: string;
  readonly channels?: readonly NotificationChannelName[];
  readonly smsTemplate?: string;
  readonly render: (params: P) => { title: string; message: string };
}

function formatMembershipRoleFa(
  role: "COACH" | "PLAYER",
  isHeadCoach?: boolean,
): string {
  if (role === "PLAYER") return "بازیکن";
  return isHeadCoach ? "سرمربی" : "مربی";
}

const LEAGUE_STATUS_FA: Record<string, string> = {
  INACTIVE: "غیرفعال",
  REGISTRATION: "در حال ثبت‌نام",
  ACTIVE: "فعال",
  FINISHED: "پایان‌یافته",
};

export const ADMIN_NOTIFICATION_TEMPLATES = {
  // ── Users & Admin Access ────────────────────────────────────────────────
  "user.created": {
    requiredPermission: "users.view",
    action: "create",
    entityType: "USER",
    render: (p: { fullName: string }) => ({
      title: "کاربر جدید ایجاد شد",
      message: `کاربر «${p.fullName}» در سیستم ثبت شد.`,
    }),
  },
  "user.updated": {
    requiredPermission: "users.view",
    action: "update",
    entityType: "USER",
    render: (p: { fullName: string }) => ({
      title: "اطلاعات کاربر ویرایش شد",
      message: `اطلاعات کاربر «${p.fullName}» به‌روزرسانی شد.`,
    }),
  },
  "user.deleted": {
    requiredPermission: "users.view",
    action: "delete",
    entityType: "USER",
    render: (p: { userId: number }) => ({
      title: "کاربر حذف شد",
      message: `کاربر با شناسه #${p.userId} حذف (آرشیو) شد.`,
    }),
  },
  "user.restored": {
    requiredPermission: "users.view",
    action: "restore",
    entityType: "USER",
    render: (p: { fullName: string }) => ({
      title: "کاربر بازیابی شد",
      message: `حساب کاربر «${p.fullName}» بازیابی شد.`,
    }),
  },
  "user.password_reset": {
    requiredPermission: "users.view",
    action: "password_reset",
    entityType: "USER",
    render: (p: { userId: number }) => ({
      title: "رمز عبور کاربر بازنشانی شد",
      message: `رمز عبور کاربر با شناسه #${p.userId} توسط ادمین بازنشانی شد.`,
    }),
  },
  "user.admin_status_updated": {
    requiredPermission: "users.view",
    action: "permission_change",
    entityType: "USER",
    render: (p: { label: string; isAdmin: boolean }) => ({
      title: p.isAdmin ? "دسترسی ادمین اعطا شد" : "دسترسی ادمین لغو شد",
      message: `وضعیت ادمینی کاربر «${p.label}» ${p.isAdmin ? "فعال" : "غیرفعال"} شد.`,
    }),
  },
  "user.permissions_updated": {
    requiredPermission: "users.view",
    action: "permission_change",
    entityType: "USER",
    render: (p: { userId: number }) => ({
      title: "دسترسی‌های ادمین ویرایش شد",
      message: `سطح دسترسی ادمین با شناسه #${p.userId} به‌روزرسانی شد.`,
    }),
  },

  // ── Organizations ───────────────────────────────────────────────────────
  "organization.created": {
    requiredPermission: "organizations.view",
    action: "create",
    entityType: "ORGANIZATION",
    render: (p: { name: string }) => ({
      title: "سازمان جدید ایجاد شد",
      message: `سازمان «${p.name}» ثبت شد.`,
    }),
  },
  "organization.updated": {
    requiredPermission: "organizations.view",
    action: "update",
    entityType: "ORGANIZATION",
    render: (p: { name: string }) => ({
      title: "سازمان ویرایش شد",
      message: `اطلاعات سازمان «${p.name}» به‌روزرسانی شد.`,
    }),
  },
  "organization.deleted": {
    requiredPermission: "organizations.view",
    action: "delete",
    entityType: "ORGANIZATION",
    render: (p: { orgId: number }) => ({
      title: "سازمان حذف شد",
      message: `سازمان با شناسه #${p.orgId} حذف شد.`,
    }),
  },
  "organization.restored": {
    requiredPermission: "organizations.view",
    action: "restore",
    entityType: "ORGANIZATION",
    render: (p: { name: string }) => ({
      title: "سازمان بازیابی شد",
      message: `سازمان «${p.name}» بازیابی شد.`,
    }),
  },

  // ── Teams & Team Roster ─────────────────────────────────────────────────
  "team.created": {
    requiredPermission: "teams.view",
    action: "create",
    entityType: "TEAM",
    render: (p: { name: string }) => ({
      title: "تیم جدید ایجاد شد",
      message: `تیم «${p.name}» ثبت شد.`,
    }),
  },
  "team.updated": {
    requiredPermission: "teams.view",
    action: "update",
    entityType: "TEAM",
    render: (p: { name: string }) => ({
      title: "تیم ویرایش شد",
      message: `اطلاعات تیم «${p.name}» به‌روزرسانی شد.`,
    }),
  },
  "team.deleted": {
    requiredPermission: "teams.view",
    action: "delete",
    entityType: "TEAM",
    render: (p: { teamId: number }) => ({
      title: "تیم حذف شد",
      message: `تیم با شناسه #${p.teamId} حذف شد.`,
    }),
  },
  "team.restored": {
    requiredPermission: "teams.view",
    action: "restore",
    entityType: "TEAM",
    render: (p: { name: string }) => ({
      title: "تیم بازیابی شد",
      message: `تیم «${p.name}» بازیابی شد.`,
    }),
  },
  "roster.member_added": {
    requiredPermission: "roster.view",
    action: "create",
    entityType: "TEAM",
    render: (p: { teamId: number }) => ({
      title: "عضو جدید به راستر تیم اضافه شد",
      message: `عضو جدیدی به راستر تیم #${p.teamId} اضافه شد.`,
    }),
  },
  "roster.member_updated": {
    requiredPermission: "roster.view",
    action: "update",
    entityType: "TEAM",
    render: (p: { teamId: number; memberId: number }) => ({
      title: "عضو راستر تیم ویرایش شد",
      message: `اطلاعات عضو #${p.memberId} در راستر تیم #${p.teamId} به‌روزرسانی شد.`,
    }),
  },
  "roster.member_removed": {
    requiredPermission: "roster.view",
    action: "delete",
    entityType: "TEAM",
    render: (p: { teamId: number; memberId: number }) => ({
      title: "عضو از راستر تیم حذف شد",
      message: `عضو #${p.memberId} از راستر تیم #${p.teamId} حذف شد.`,
    }),
  },

  // ── Seasons ─────────────────────────────────────────────────────────────
  "season.created": {
    requiredPermission: "seasons.view",
    action: "create",
    entityType: "SEASON",
    render: (p: { name: string }) => ({
      title: "فصل جدید ایجاد شد",
      message: `فصل «${p.name}» ثبت شد.`,
    }),
  },
  "season.updated": {
    requiredPermission: "seasons.view",
    action: "update",
    entityType: "SEASON",
    render: (p: { name: string }) => ({
      title: "فصل ویرایش شد",
      message: `اطلاعات فصل «${p.name}» به‌روزرسانی شد.`,
    }),
  },
  "season.deleted": {
    requiredPermission: "seasons.view",
    action: "delete",
    entityType: "SEASON",
    render: (p: { seasonId: number }) => ({
      title: "فصل حذف شد",
      message: `فصل با شناسه #${p.seasonId} حذف شد.`,
    }),
  },

  // ── Age Categories & Cutoffs ────────────────────────────────────────────
  "age_category.created": {
    requiredPermission: "age-categories.view",
    action: "create",
    entityType: "AGE_CATEGORY",
    render: (p: { name: string }) => ({
      title: "رده سنی جدید ایجاد شد",
      message: `رده سنی «${p.name}» ثبت شد.`,
    }),
  },
  "age_category.updated": {
    requiredPermission: "age-categories.view",
    action: "update",
    entityType: "AGE_CATEGORY",
    render: (p: { name: string }) => ({
      title: "رده سنی ویرایش شد",
      message: `رده سنی «${p.name}» به‌روزرسانی شد.`,
    }),
  },
  "age_category.deleted": {
    requiredPermission: "age-categories.view",
    action: "delete",
    entityType: "AGE_CATEGORY",
    render: (p: { ageCategoryId: number }) => ({
      title: "رده سنی حذف شد",
      message: `رده سنی با شناسه #${p.ageCategoryId} حذف شد.`,
    }),
  },
  "age_category_cutoff.created": {
    requiredPermission: "age-categories.view",
    action: "create",
    entityType: "AGE_CATEGORY_CUTOFF",
    render: (p: { cutoffId: number; ageCategoryId: number }) => ({
      title: "حدنصاب سنی جدید ثبت شد",
      message: `حدنصاب سنی جدید (#${p.cutoffId}) برای رده سنی #${p.ageCategoryId} ثبت شد.`,
    }),
  },
  "age_category_cutoff.updated": {
    requiredPermission: "age-categories.view",
    action: "update",
    entityType: "AGE_CATEGORY_CUTOFF",
    render: (p: { cutoffId: number }) => ({
      title: "حدنصاب سنی ویرایش شد",
      message: `حدنصاب سنی #${p.cutoffId} به‌روزرسانی شد.`,
    }),
  },
  "age_category_cutoff.deleted": {
    requiredPermission: "age-categories.view",
    action: "delete",
    entityType: "AGE_CATEGORY_CUTOFF",
    render: (p: { cutoffId: number }) => ({
      title: "حدنصاب سنی حذف شد",
      message: `حدنصاب سنی #${p.cutoffId} حذف شد.`,
    }),
  },

  // ── League Series & Editions ────────────────────────────────────────────
  "league_series.created": {
    requiredPermission: "league-series.view",
    action: "create",
    entityType: "LEAGUE_SERIES",
    render: (p: { name: string }) => ({
      title: "لیگ جدید ایجاد شد",
      message: `لیگ «${p.name}» ثبت شد.`,
    }),
  },
  "league_series.updated": {
    requiredPermission: "league-series.view",
    action: "update",
    entityType: "LEAGUE_SERIES",
    render: (p: { name: string }) => ({
      title: "لیگ ویرایش شد",
      message: `اطلاعات لیگ «${p.name}» به‌روزرسانی شد.`,
    }),
  },
  "league_series.deleted": {
    requiredPermission: "league-series.view",
    action: "delete",
    entityType: "LEAGUE_SERIES",
    render: (p: { seriesId: number }) => ({
      title: "لیگ حذف شد",
      message: `لیگ با شناسه #${p.seriesId} حذف شد.`,
    }),
  },
  "league_series.status_updated": {
    requiredPermission: "league-series.view",
    action: "status_change",
    entityType: "LEAGUE_SERIES",
    render: (p: { name: string; status: "ACTIVE" | "INACTIVE" }) => ({
      title: "وضعیت لیگ تغییر کرد",
      message: `وضعیت لیگ «${p.name}» به ${p.status === "ACTIVE" ? "فعال" : "غیرفعال"} تغییر کرد.`,
    }),
  },
  "league_edition.created": {
    requiredPermission: "leagues.view",
    action: "create",
    entityType: "LEAGUE_EDITION",
    render: (p: { editionId: number }) => ({
      title: "دوره جدید لیگ ایجاد شد",
      message: `دوره لیگ #${p.editionId} ایجاد شد.`,
    }),
  },
  "league_edition.updated": {
    requiredPermission: "leagues.view",
    action: "update",
    entityType: "LEAGUE_EDITION",
    render: (p: { editionId: number }) => ({
      title: "دوره لیگ ویرایش شد",
      message: `اطلاعات دوره لیگ #${p.editionId} به‌روزرسانی شد.`,
    }),
  },
  "league_edition.status_updated": {
    requiredPermission: "leagues.view",
    action: "status_change",
    entityType: "LEAGUE_EDITION",
    render: (p: { editionId: number; status: string }) => ({
      title: "وضعیت دوره لیگ تغییر کرد",
      message: `وضعیت دوره لیگ #${p.editionId} به «${LEAGUE_STATUS_FA[p.status] ?? p.status}» تغییر کرد.`,
    }),
  },
  "league_edition.auto_activated": {
    requiredPermission: "leagues.view",
    action: "status_change",
    entityType: "LEAGUE_EDITION",
    render: (p: { editionId: number }) => ({
      title: "دوره لیگ به صورت خودکار فعال شد",
      message: `مهلت ثبت‌نام دوره لیگ #${p.editionId} به پایان رسید و دوره به‌صورت خودکار به وضعیت «فعال» تغییر یافت.`,
    }),
  },
  "league_edition.activation_blocked": {
    requiredPermission: "leagues.update",
    action: "status_change",
    entityType: "LEAGUE_EDITION",
    render: (p: { leagueName: string; incompleteCount: number }) => ({
      title: "عدم فعال‌سازی خودکار دوره لیگ",
      message: `مهلت ثبت‌نام دوره «${p.leagueName}» به پایان رسید، اما به دلیل ناقص بودن راستر ${p.incompleteCount} تیم یا کمبود تیم، دوره به وضعیت فعال تغییر نکرد.`,
    }),
  },
  "league_edition.deleted": {
    requiredPermission: "leagues.view",
    action: "delete",
    entityType: "LEAGUE_EDITION",
    render: (p: { editionId: number }) => ({
      title: "دوره لیگ حذف شد",
      message: `دوره لیگ #${p.editionId} حذف شد.`,
    }),
  },
  "league_format.updated": {
    requiredPermission: "leagues.view",
    action: "update",
    entityType: "LEAGUE_EDITION",
    render: (p: { editionId: number }) => ({
      title: "ساختار دوره لیگ به‌روزرسانی شد",
      message: `ساختار مسابقات دوره لیگ #${p.editionId} تغییر کرد.`,
    }),
  },

  // ── League Teams & League Roster ────────────────────────────────────────
  "league_team.registered": {
    requiredPermission: "league-teams.view",
    action: "create",
    entityType: "LEAGUE_EDITION",
    render: (p: { teamId: number; editionId: number }) => ({
      title: "تیم در دوره لیگ ثبت‌نام شد",
      message: `تیم #${p.teamId} در دوره لیگ #${p.editionId} ثبت‌نام شد.`,
    }),
  },
  "league_team.registered_by_manager": {
    requiredPermission: "league-teams.view",
    action: "create",
    entityType: "LEAGUE_EDITION",
    render: (p: { teamName: string; leagueName: string }) => ({
      title: "ثبت‌نام تیم جدید در لیگ",
      message: `تیم «${p.teamName}» توسط مدیر سازمان در دوره «${p.leagueName}» ثبت‌نام شد.`,
    }),
  },
  "league_registration.requested": {
    requiredPermission: "league-registrations.view",
    action: "create",
    entityType: "LEAGUE_REGISTRATION_REQUEST",
    render: (p: { teamName: string; leagueName: string }) => ({
      title: "درخواست جدید ثبت‌نام در لیگ",
      message: `درخواست ثبت‌نام تیم «${p.teamName}» برای دوره «${p.leagueName}» ارسال شد و در انتظار بررسی است.`,
    }),
  },
  "league_invite.sent": {
    requiredPermission: "league-teams.view",
    action: "invite",
    entityType: "LEAGUE_REGISTRATION_REQUEST",
    render: (p: { teamName: string; leagueName: string }) => ({
      title: "دعوت‌نامه لیگ ارسال شد",
      message: `دعوت‌نامه حضور تیم «${p.teamName}» در دوره «${p.leagueName}» برای مدیر باشگاه ارسال شد.`,
    }),
  },
  "league_invite.accepted": {
    requiredPermission: "league-teams.view",
    action: "accept",
    entityType: "LEAGUE_REGISTRATION_REQUEST",
    render: (p: { teamName: string; leagueName: string }) => ({
      title: "دعوت‌نامه لیگ پذیرفته شد",
      message: `مدیر باشگاه تیم «${p.teamName}» دعوت حضور در دوره «${p.leagueName}» را پذیرفت و تیم ثبت شد.`,
    }),
  },
  "league_invite.rejected": {
    requiredPermission: "league-teams.view",
    action: "reject",
    entityType: "LEAGUE_REGISTRATION_REQUEST",
    render: (p: {
      teamName: string;
      leagueName: string;
      responseNote?: string | null;
    }) => ({
      title: "دعوت‌نامه لیگ رد شد",
      message: p.responseNote
        ? `مدیر باشگاه تیم «${p.teamName}» دعوت حضور در دوره «${p.leagueName}» را رد کرد. دلیل: ${p.responseNote}`
        : `مدیر باشگاه تیم «${p.teamName}» دعوت حضور در دوره «${p.leagueName}» را رد کرد.`,
    }),
  },
  "league_invite.canceled": {
    requiredPermission: "league-teams.view",
    action: "cancel",
    entityType: "LEAGUE_REGISTRATION_REQUEST",
    render: (p: { teamName: string; leagueName: string }) => ({
      title: "دعوت‌نامه لیگ لغو شد",
      message: `دعوت‌نامه حضور تیم «${p.teamName}» در دوره «${p.leagueName}» لغو شد.`,
    }),
  },
  "league_team.unregistered": {
    requiredPermission: "league-teams.view",
    action: "delete",
    entityType: "LEAGUE_EDITION",
    render: (p: { leagueTeamId: number; editionId: number }) => ({
      title: "تیم از دوره لیگ حذف شد",
      message: `تیم لیگ #${p.leagueTeamId} از دوره لیگ #${p.editionId} حذف شد.`,
    }),
  },
  "league_roster.members_added": {
    requiredPermission: "league-roster.view",
    action: "create",
    entityType: "LEAGUE_TEAM",
    render: (p: { count: number; leagueTeamId: number; editionId: number }) => ({
      title: "اعضا به راستر لیگ اضافه شدند",
      message: `${p.count} عضو به راستر تیم لیگ #${p.leagueTeamId} در دوره #${p.editionId} اضافه شدند.`,
    }),
  },
  "league_roster.member_removed": {
    requiredPermission: "league-roster.view",
    action: "delete",
    entityType: "LEAGUE_TEAM",
    render: (p: { memberId: number; leagueTeamId: number; editionId: number }) => ({
      title: "عضو از راستر لیگ حذف شد",
      message: `عضو #${p.memberId} از راستر تیم لیگ #${p.leagueTeamId} در دوره #${p.editionId} حذف شد.`,
    }),
  },

  // ── Groups ──────────────────────────────────────────────────────────────
  "group.created": {
    requiredPermission: "groups.view",
    action: "create",
    entityType: "GROUP",
    render: (p: { name: string; editionId: number }) => ({
      title: "گروه جدید ایجاد شد",
      message: `گروه «${p.name}» در دوره لیگ #${p.editionId} ایجاد شد.`,
    }),
  },
  "group.updated": {
    requiredPermission: "groups.view",
    action: "update",
    entityType: "GROUP",
    render: (p: { name: string; editionId: number }) => ({
      title: "گروه ویرایش شد",
      message: `اطلاعات گروه «${p.name}» در دوره لیگ #${p.editionId} به‌روزرسانی شد.`,
    }),
  },
  "group.deleted": {
    requiredPermission: "groups.view",
    action: "delete",
    entityType: "GROUP",
    render: (p: { groupId: number; editionId: number }) => ({
      title: "گروه حذف شد",
      message: `گروه #${p.groupId} از دوره لیگ #${p.editionId} حذف شد.`,
    }),
  },
  "group.team_assigned": {
    requiredPermission: "groups.view",
    action: "update",
    entityType: "GROUP",
    render: (p: { leagueTeamId: number; groupId: number; editionId: number }) => ({
      title: "تیم به گروه اضافه شد",
      message: `تیم لیگ #${p.leagueTeamId} به گروه #${p.groupId} در دوره لیگ #${p.editionId} اضافه شد.`,
    }),
  },
  "group.team_removed": {
    requiredPermission: "groups.view",
    action: "update",
    entityType: "GROUP",
    render: (p: { leagueTeamId: number; groupId: number; editionId: number }) => ({
      title: "تیم از گروه حذف شد",
      message: `تیم لیگ #${p.leagueTeamId} از گروه #${p.groupId} در دوره لیگ #${p.editionId} حذف شد.`,
    }),
  },

  // ── Games & Results ─────────────────────────────────────────────────────
  "game.created": {
    requiredPermission: "games.view",
    action: "create",
    entityType: "GAME",
    render: (p: { homeTeam: string; awayTeam: string; editionId: number }) => ({
      title: "بازی جدید ثبت شد",
      message: `بازی «${p.homeTeam}» مقابل «${p.awayTeam}» در دوره لیگ #${p.editionId} ثبت شد.`,
    }),
  },
  "game.schedule_updated": {
    requiredPermission: "games.view",
    action: "update",
    entityType: "GAME",
    render: (p: { homeTeam: string; awayTeam: string }) => ({
      title: "زمان‌بندی بازی ویرایش شد",
      message: `زمان بازی «${p.homeTeam}» مقابل «${p.awayTeam}» به‌روزرسانی شد.`,
    }),
  },
  "game.started": {
    requiredPermission: "games.view",
    action: "status_change",
    entityType: "GAME",
    render: (p: { homeTeam: string; awayTeam: string }) => ({
      title: "مسابقه شروع شد",
      message: `مسابقه «${p.homeTeam}» مقابل «${p.awayTeam}» آغاز شد.`,
    }),
  },
  "game.canceled": {
    requiredPermission: "games.view",
    action: "status_change",
    entityType: "GAME",
    render: (p: { homeTeam: string; awayTeam: string }) => ({
      title: "مسابقه لغو شد",
      message: `مسابقه «${p.homeTeam}» مقابل «${p.awayTeam}» لغو شد.`,
    }),
  },
  "game.result_entered": {
    requiredPermission: "games.view",
    action: "result",
    entityType: "GAME",
    render: (p: {
      homeTeam: string;
      awayTeam: string;
      homeScore: number;
      awayScore: number;
    }) => ({
      title: "نتیجه مسابقه ثبت شد",
      message: `نتیجه بازی «${p.homeTeam}» (${p.homeScore}) - «${p.awayTeam}» (${p.awayScore}) ثبت شد.`,
    }),
  },
  "game.result_cleared": {
    requiredPermission: "games.view",
    action: "update",
    entityType: "GAME",
    render: (p: { homeTeam: string; awayTeam: string }) => ({
      title: "نتیجه مسابقه پاک شد",
      message: `نتیجه بازی «${p.homeTeam}» مقابل «${p.awayTeam}» پاک شد.`,
    }),
  },
  "game.finished": {
    requiredPermission: "games.view",
    action: "result",
    entityType: "GAME",
    render: (p: {
      homeTeam: string;
      awayTeam: string;
      homeScore: number;
      awayScore: number;
    }) => ({
      title: "مسابقه به پایان رسید",
      message: `مسابقه «${p.homeTeam}» (${p.homeScore}) - «${p.awayTeam}» (${p.awayScore}) به پایان رسید.`,
    }),
  },
  "game.manual_stats_saved": {
    requiredPermission: "games.view",
    action: "update",
    entityType: "GAME",
    render: (p: { homeTeam: string; awayTeam: string }) => ({
      title: "آمار دستی بازی ذخیره شد",
      message: `آمار بازیکنان بازی «${p.homeTeam}» مقابل «${p.awayTeam}» به‌صورت دستی ذخیره شد.`,
    }),
  },
  "game.deleted": {
    requiredPermission: "games.view",
    action: "delete",
    entityType: "GAME",
    render: (p: { gameId: number; editionId: number }) => ({
      title: "مسابقه حذف شد",
      message: `مسابقه #${p.gameId} از دوره لیگ #${p.editionId} حذف شد.`,
    }),
  },

  // ── Brackets ────────────────────────────────────────────────────────────
  "bracket.created": {
    requiredPermission: "brackets.view",
    action: "create",
    entityType: "BRACKET",
    render: (p: { editionId: number }) => ({
      title: "براکت جدید ایجاد شد",
      message: `براکت مرحله حذفی دوره لیگ #${p.editionId} در حالت پیش‌نویس ایجاد شد.`,
    }),
  },
  "bracket.round_updated": {
    requiredPermission: "brackets.view",
    action: "update",
    entityType: "BRACKET",
    render: (p: { editionId: number; roundNumber: number; bestOf: number }) => ({
      title: "تنظیمات دور براکت ویرایش شد",
      message: `تعداد بازی‌های دور ${p.roundNumber} براکت دوره لیگ #${p.editionId} به ${p.bestOf} تغییر کرد.`,
    }),
  },
  "bracket.slots_swapped": {
    requiredPermission: "brackets.view",
    action: "update",
    entityType: "BRACKET",
    render: (p: { editionId: number }) => ({
      title: "جایگاه تیم‌ها در براکت جابه‌جا شد",
      message: `جایگاه دو تیم در براکت دوره لیگ #${p.editionId} جابه‌جا شد.`,
    }),
  },
  "bracket.status_updated": {
    requiredPermission: "brackets.view",
    action: "status_change",
    entityType: "BRACKET",
    render: (p: { editionId: number; status: "DRAFT" | "PUBLISHED" }) => ({
      title:
        p.status === "PUBLISHED"
          ? "براکت منتشر شد"
          : "براکت به پیش‌نویس بازگشت",
      message: `وضعیت براکت دوره لیگ #${p.editionId} به ${p.status === "PUBLISHED" ? "منتشرشده" : "پیش‌نویس"} تغییر کرد.`,
    }),
  },
  "bracket.deleted": {
    requiredPermission: "brackets.view",
    action: "delete",
    entityType: "BRACKET",
    render: (p: { editionId: number }) => ({
      title: "براکت حذف شد",
      message: `براکت دوره لیگ #${p.editionId} حذف شد.`,
    }),
  },
} as const;

export type AdminNotificationType = keyof typeof ADMIN_NOTIFICATION_TEMPLATES;
export type AdminTemplateParams<K extends AdminNotificationType> = Parameters<
  (typeof ADMIN_NOTIFICATION_TEMPLATES)[K]["render"]
>[0];

export const ORGANIZER_NOTIFICATION_TEMPLATES = {
  // ── Seasons ─────────────────────────────────────────────────────────────
  "season.created": {
    requiredPermission: "seasons.view" as const,
    action: "create" as const,
    entityType: "SEASON",
    render: (p: { name: string }) => ({
      title: "فصل جدید ایجاد شد",
      message: `فصل «${p.name}» ثبت شد.`,
    }),
  },
  "season.updated": {
    requiredPermission: "seasons.view" as const,
    action: "update" as const,
    entityType: "SEASON",
    render: (p: { name: string }) => ({
      title: "فصل ویرایش شد",
      message: `اطلاعات فصل «${p.name}» به‌روزرسانی شد.`,
    }),
  },
  "season.deleted": {
    requiredPermission: "seasons.view" as const,
    action: "delete" as const,
    entityType: "SEASON",
    render: (p: { seasonId: number }) => ({
      title: "فصل حذف شد",
      message: `فصل با شناسه #${p.seasonId} حذف شد.`,
    }),
  },

  // ── Age Category Cutoffs ────────────────────────────────────────────────
  "age_category_cutoff.created": {
    requiredPermission: "age-category-cutoffs.view" as const,
    action: "create" as const,
    entityType: "AGE_CATEGORY_CUTOFF",
    render: (p: { cutoffId: number; ageCategoryId: number }) => ({
      title: "حدنصاب سنی جدید ثبت شد",
      message: `حدنصاب سنی جدید (#${p.cutoffId}) برای رده سنی #${p.ageCategoryId} ثبت شد.`,
    }),
  },
  "age_category_cutoff.updated": {
    requiredPermission: "age-category-cutoffs.view" as const,
    action: "update" as const,
    entityType: "AGE_CATEGORY_CUTOFF",
    render: (p: { cutoffId: number }) => ({
      title: "حدنصاب سنی ویرایش شد",
      message: `حدنصاب سنی #${p.cutoffId} به‌روزرسانی شد.`,
    }),
  },
  "age_category_cutoff.deleted": {
    requiredPermission: "age-category-cutoffs.view" as const,
    action: "delete" as const,
    entityType: "AGE_CATEGORY_CUTOFF",
    render: (p: { cutoffId: number }) => ({
      title: "حدنصاب سنی حذف شد",
      message: `حدنصاب سنی #${p.cutoffId} حذف شد.`,
    }),
  },

  // ── League Series & Editions ────────────────────────────────────────────
  "league_series.created": {
    requiredPermission: "league-series.view" as const,
    action: "create" as const,
    entityType: "LEAGUE_SERIES",
    render: (p: { name: string }) => ({
      title: "لیگ جدید ایجاد شد",
      message: `لیگ «${p.name}» ثبت شد.`,
    }),
  },
  "league_series.updated": {
    requiredPermission: "league-series.view" as const,
    action: "update" as const,
    entityType: "LEAGUE_SERIES",
    render: (p: { name: string }) => ({
      title: "لیگ ویرایش شد",
      message: `اطلاعات لیگ «${p.name}» به‌روزرسانی شد.`,
    }),
  },
  "league_series.deleted": {
    requiredPermission: "league-series.view" as const,
    action: "delete" as const,
    entityType: "LEAGUE_SERIES",
    render: (p: { seriesId: number }) => ({
      title: "لیگ حذف شد",
      message: `لیگ با شناسه #${p.seriesId} حذف شد.`,
    }),
  },
  "league_series.status_updated": {
    requiredPermission: "league-series.view" as const,
    action: "status_change" as const,
    entityType: "LEAGUE_SERIES",
    render: (p: { name: string; status: "ACTIVE" | "INACTIVE" }) => ({
      title: "وضعیت لیگ تغییر کرد",
      message: `وضعیت لیگ «${p.name}» به ${p.status === "ACTIVE" ? "فعال" : "غیرفعال"} تغییر کرد.`,
    }),
  },
  "league_edition.created": {
    requiredPermission: "leagues.view" as const,
    action: "create" as const,
    entityType: "LEAGUE_EDITION",
    render: (p: { editionId: number }) => ({
      title: "دوره جدید لیگ ایجاد شد",
      message: `دوره لیگ #${p.editionId} ایجاد شد.`,
    }),
  },
  "league_edition.updated": {
    requiredPermission: "leagues.view" as const,
    action: "update" as const,
    entityType: "LEAGUE_EDITION",
    render: (p: { editionId: number }) => ({
      title: "دوره لیگ ویرایش شد",
      message: `اطلاعات دوره لیگ #${p.editionId} به‌روزرسانی شد.`,
    }),
  },
  "league_edition.status_updated": {
    requiredPermission: "leagues.view" as const,
    action: "status_change" as const,
    entityType: "LEAGUE_EDITION",
    render: (p: { editionId: number; status: string }) => ({
      title: "وضعیت دوره لیگ تغییر کرد",
      message: `وضعیت دوره لیگ #${p.editionId} به «${LEAGUE_STATUS_FA[p.status] ?? p.status}» تغییر کرد.`,
    }),
  },
  "league_edition.auto_activated": {
    requiredPermission: "leagues.view" as const,
    action: "status_change" as const,
    entityType: "LEAGUE_EDITION",
    render: (p: { editionId: number }) => ({
      title: "دوره لیگ به صورت خودکار فعال شد",
      message: `مهلت ثبت‌نام دوره لیگ #${p.editionId} به پایان رسید و دوره به‌صورت خودکار به وضعیت «فعال» تغییر یافت.`,
    }),
  },
  "league_edition.activation_blocked": {
    requiredPermission: "leagues.update" as const,
    action: "status_change" as const,
    entityType: "LEAGUE_EDITION",
    render: (p: { leagueName: string; incompleteCount: number }) => ({
      title: "عدم فعال‌سازی خودکار دوره لیگ",
      message: `مهلت ثبت‌نام دوره «${p.leagueName}» به پایان رسید، اما به دلیل ناقص بودن راستر ${p.incompleteCount} تیم یا کمبود تیم، دوره به وضعیت فعال تغییر نکرد.`,
    }),
  },
  "league_edition.deleted": {
    requiredPermission: "leagues.view" as const,
    action: "delete" as const,
    entityType: "LEAGUE_EDITION",
    render: (p: { editionId: number }) => ({
      title: "دوره لیگ حذف شد",
      message: `دوره لیگ #${p.editionId} حذف شد.`,
    }),
  },
  "league_format.updated": {
    requiredPermission: "leagues.view" as const,
    action: "update" as const,
    entityType: "LEAGUE_EDITION",
    render: (p: { editionId: number }) => ({
      title: "ساختار دوره لیگ به‌روزرسانی شد",
      message: `ساختار مسابقات دوره لیگ #${p.editionId} تغییر کرد.`,
    }),
  },

  // ── League Teams, Registrations & Roster ────────────────────────────────
  "league_team.registered": {
    requiredPermission: "league-teams.view" as const,
    action: "create" as const,
    entityType: "LEAGUE_EDITION",
    render: (p: { teamId: number; editionId: number }) => ({
      title: "تیم در دوره لیگ ثبت‌نام شد",
      message: `تیم #${p.teamId} در دوره لیگ #${p.editionId} ثبت‌نام شد.`,
    }),
  },
  "league_team.registered_by_manager": {
    requiredPermission: "league-teams.view" as const,
    action: "create" as const,
    entityType: "LEAGUE_EDITION",
    render: (p: { teamName: string; leagueName: string }) => ({
      title: "ثبت‌نام تیم جدید در لیگ",
      message: `تیم «${p.teamName}» توسط مدیر سازمان در دوره «${p.leagueName}» ثبت‌نام شد.`,
    }),
  },
  "league_registration.requested": {
    requiredPermission: "league-registrations.view" as const,
    action: "create" as const,
    entityType: "LEAGUE_REGISTRATION_REQUEST",
    render: (p: { teamName: string; leagueName: string }) => ({
      title: "درخواست جدید ثبت‌نام در لیگ",
      message: `درخواست ثبت‌نام تیم «${p.teamName}» برای دوره «${p.leagueName}» ارسال شد و در انتظار بررسی است.`,
    }),
  },
  "league_registration.approved": {
    requiredPermission: "league-registrations.view" as const,
    action: "accept" as const,
    entityType: "LEAGUE_REGISTRATION_REQUEST",
    render: (p: { teamName: string; leagueName: string }) => ({
      title: "درخواست ثبت‌نام تایید شد",
      message: `درخواست ثبت‌نام تیم «${p.teamName}» در دوره «${p.leagueName}» تایید شد.`,
    }),
  },
  "league_registration.rejected": {
    requiredPermission: "league-registrations.view" as const,
    action: "reject" as const,
    entityType: "LEAGUE_REGISTRATION_REQUEST",
    render: (p: {
      teamName: string;
      leagueName: string;
      responseNote?: string | null;
    }) => ({
      title: "درخواست ثبت‌نام رد شد",
      message: p.responseNote
        ? `درخواست ثبت‌نام تیم «${p.teamName}» در دوره «${p.leagueName}» رد شد. دلیل: ${p.responseNote}`
        : `درخواست ثبت‌نام تیم «${p.teamName}» در دوره «${p.leagueName}» رد شد.`,
    }),
  },
  "league_registration.canceled": {
    requiredPermission: "league-registrations.view" as const,
    action: "cancel" as const,
    entityType: "LEAGUE_REGISTRATION_REQUEST",
    render: (p: { teamName: string; leagueName: string }) => ({
      title: "درخواست ثبت‌نام لغو شد",
      message: `درخواست ثبت‌نام تیم «${p.teamName}» برای دوره «${p.leagueName}» توسط باشگاه لغو شد.`,
    }),
  },
  "league_invite.sent": {
    requiredPermission: "league-teams.view" as const,
    action: "invite" as const,
    entityType: "LEAGUE_REGISTRATION_REQUEST",
    render: (p: { teamName: string; leagueName: string }) => ({
      title: "دعوت‌نامه لیگ ارسال شد",
      message: `دعوت‌نامه حضور تیم «${p.teamName}» در دوره «${p.leagueName}» برای مدیر باشگاه ارسال شد.`,
    }),
  },
  "league_invite.accepted": {
    requiredPermission: "league-teams.view" as const,
    action: "accept" as const,
    entityType: "LEAGUE_REGISTRATION_REQUEST",
    render: (p: { teamName: string; leagueName: string }) => ({
      title: "دعوت‌نامه لیگ پذیرفته شد",
      message: `مدیر باشگاه تیم «${p.teamName}» دعوت حضور در دوره «${p.leagueName}» را پذیرفت و تیم ثبت شد.`,
    }),
  },
  "league_invite.rejected": {
    requiredPermission: "league-teams.view" as const,
    action: "reject" as const,
    entityType: "LEAGUE_REGISTRATION_REQUEST",
    render: (p: {
      teamName: string;
      leagueName: string;
      responseNote?: string | null;
    }) => ({
      title: "دعوت‌نامه لیگ رد شد",
      message: p.responseNote
        ? `مدیر باشگاه تیم «${p.teamName}» دعوت حضور در دوره «${p.leagueName}» را رد کرد. دلیل: ${p.responseNote}`
        : `مدیر باشگاه تیم «${p.teamName}» دعوت حضور در دوره «${p.leagueName}» را رد کرد.`,
    }),
  },
  "league_invite.canceled": {
    requiredPermission: "league-teams.view" as const,
    action: "cancel" as const,
    entityType: "LEAGUE_REGISTRATION_REQUEST",
    render: (p: { teamName: string; leagueName: string }) => ({
      title: "دعوت‌نامه لیگ لغو شد",
      message: `دعوت‌نامه حضور تیم «${p.teamName}» در دوره «${p.leagueName}» لغو شد.`,
    }),
  },
  "league_team.unregistered": {
    requiredPermission: "league-teams.view" as const,
    action: "delete" as const,
    entityType: "LEAGUE_EDITION",
    render: (p: { leagueTeamId: number; editionId: number }) => ({
      title: "تیم از دوره لیگ حذف شد",
      message: `تیم لیگ #${p.leagueTeamId} از دوره لیگ #${p.editionId} حذف شد.`,
    }),
  },
  "league_roster.members_added": {
    requiredPermission: "league-roster.view" as const,
    action: "create" as const,
    entityType: "LEAGUE_TEAM",
    render: (p: { count: number; leagueTeamId: number; editionId: number }) => ({
      title: "اعضا به راستر لیگ اضافه شدند",
      message: `${p.count} عضو به راستر تیم لیگ #${p.leagueTeamId} در دوره #${p.editionId} اضافه شدند.`,
    }),
  },
  "league_roster.member_removed": {
    requiredPermission: "league-roster.view" as const,
    action: "delete" as const,
    entityType: "LEAGUE_TEAM",
    render: (p: { memberId: number; leagueTeamId: number; editionId: number }) => ({
      title: "عضو از راستر لیگ حذف شد",
      message: `عضو #${p.memberId} از راستر تیم لیگ #${p.leagueTeamId} در دوره #${p.editionId} حذف شد.`,
    }),
  },

  // ── Groups ──────────────────────────────────────────────────────────────
  "group.created": {
    requiredPermission: "groups.view" as const,
    action: "create" as const,
    entityType: "GROUP",
    render: (p: { name: string; editionId: number }) => ({
      title: "گروه جدید ایجاد شد",
      message: `گروه «${p.name}» در دوره لیگ #${p.editionId} ایجاد شد.`,
    }),
  },
  "group.updated": {
    requiredPermission: "groups.view" as const,
    action: "update" as const,
    entityType: "GROUP",
    render: (p: { name: string; editionId: number }) => ({
      title: "گروه ویرایش شد",
      message: `اطلاعات گروه «${p.name}» در دوره لیگ #${p.editionId} به‌روزرسانی شد.`,
    }),
  },
  "group.deleted": {
    requiredPermission: "groups.view" as const,
    action: "delete" as const,
    entityType: "GROUP",
    render: (p: { groupId: number; editionId: number }) => ({
      title: "گروه حذف شد",
      message: `گروه #${p.groupId} از دوره لیگ #${p.editionId} حذف شد.`,
    }),
  },
  "group.team_assigned": {
    requiredPermission: "groups.view" as const,
    action: "update" as const,
    entityType: "GROUP",
    render: (p: { leagueTeamId: number; groupId: number; editionId: number }) => ({
      title: "تیم به گروه اضافه شد",
      message: `تیم لیگ #${p.leagueTeamId} به گروه #${p.groupId} در دوره لیگ #${p.editionId} اضافه شد.`,
    }),
  },
  "group.team_removed": {
    requiredPermission: "groups.view" as const,
    action: "update" as const,
    entityType: "GROUP",
    render: (p: { leagueTeamId: number; groupId: number; editionId: number }) => ({
      title: "تیم از گروه حذف شد",
      message: `تیم لیگ #${p.leagueTeamId} از گروه #${p.groupId} در دوره لیگ #${p.editionId} حذف شد.`,
    }),
  },

  // ── Games & Results ─────────────────────────────────────────────────────
  "game.created": {
    requiredPermission: "games.view" as const,
    action: "create" as const,
    entityType: "GAME",
    render: (p: { homeTeam: string; awayTeam: string; editionId: number }) => ({
      title: "بازی جدید ثبت شد",
      message: `بازی «${p.homeTeam}» مقابل «${p.awayTeam}» در دوره لیگ #${p.editionId} ثبت شد.`,
    }),
  },
  "game.schedule_updated": {
    requiredPermission: "games.view" as const,
    action: "update" as const,
    entityType: "GAME",
    render: (p: { homeTeam: string; awayTeam: string }) => ({
      title: "زمان‌بندی بازی ویرایش شد",
      message: `زمان بازی «${p.homeTeam}» مقابل «${p.awayTeam}» به‌روزرسانی شد.`,
    }),
  },
  "game.started": {
    requiredPermission: "games.view" as const,
    action: "status_change" as const,
    entityType: "GAME",
    render: (p: { homeTeam: string; awayTeam: string }) => ({
      title: "مسابقه شروع شد",
      message: `مسابقه «${p.homeTeam}» مقابل «${p.awayTeam}» آغاز شد.`,
    }),
  },
  "game.canceled": {
    requiredPermission: "games.view" as const,
    action: "status_change" as const,
    entityType: "GAME",
    render: (p: { homeTeam: string; awayTeam: string }) => ({
      title: "مسابقه لغو شد",
      message: `مسابقه «${p.homeTeam}» مقابل «${p.awayTeam}» لغو شد.`,
    }),
  },
  "game.result_entered": {
    requiredPermission: "games.view" as const,
    action: "result" as const,
    entityType: "GAME",
    render: (p: {
      homeTeam: string;
      awayTeam: string;
      homeScore: number;
      awayScore: number;
    }) => ({
      title: "نتیجه مسابقه ثبت شد",
      message: `نتیجه بازی «${p.homeTeam}» (${p.homeScore}) - «${p.awayTeam}» (${p.awayScore}) ثبت شد.`,
    }),
  },
  "game.result_cleared": {
    requiredPermission: "games.view" as const,
    action: "update" as const,
    entityType: "GAME",
    render: (p: { homeTeam: string; awayTeam: string }) => ({
      title: "نتیجه مسابقه پاک شد",
      message: `نتیجه بازی «${p.homeTeam}» مقابل «${p.awayTeam}» پاک شد.`,
    }),
  },
  "game.finished": {
    requiredPermission: "games.view" as const,
    action: "result" as const,
    entityType: "GAME",
    render: (p: {
      homeTeam: string;
      awayTeam: string;
      homeScore: number;
      awayScore: number;
    }) => ({
      title: "مسابقه به پایان رسید",
      message: `مسابقه «${p.homeTeam}» (${p.homeScore}) - «${p.awayTeam}» (${p.awayScore}) به پایان رسید.`,
    }),
  },
  "game.manual_stats_saved": {
    requiredPermission: "games.view" as const,
    action: "update" as const,
    entityType: "GAME",
    render: (p: { homeTeam: string; awayTeam: string }) => ({
      title: "آمار دستی بازی ذخیره شد",
      message: `آمار بازیکنان بازی «${p.homeTeam}» مقابل «${p.awayTeam}» به‌صورت دستی ذخیره شد.`,
    }),
  },
  "game.deleted": {
    requiredPermission: "games.view" as const,
    action: "delete" as const,
    entityType: "GAME",
    render: (p: { gameId: number; editionId: number }) => ({
      title: "مسابقه حذف شد",
      message: `مسابقه #${p.gameId} از دوره لیگ #${p.editionId} حذف شد.`,
    }),
  },

  // ── Brackets ────────────────────────────────────────────────────────────
  "bracket.created": {
    requiredPermission: "brackets.view" as const,
    action: "create" as const,
    entityType: "BRACKET",
    render: (p: { editionId: number }) => ({
      title: "براکت جدید ایجاد شد",
      message: `براکت مرحله حذفی دوره لیگ #${p.editionId} در حالت پیش‌نویس ایجاد شد.`,
    }),
  },
  "bracket.round_updated": {
    requiredPermission: "brackets.view" as const,
    action: "update" as const,
    entityType: "BRACKET",
    render: (p: { editionId: number; roundNumber: number; bestOf: number }) => ({
      title: "تنظیمات دور براکت ویرایش شد",
      message: `تعداد بازی‌های دور ${p.roundNumber} براکت دوره لیگ #${p.editionId} به ${p.bestOf} تغییر کرد.`,
    }),
  },
  "bracket.slots_swapped": {
    requiredPermission: "brackets.view" as const,
    action: "update" as const,
    entityType: "BRACKET",
    render: (p: { editionId: number }) => ({
      title: "جایگاه تیم‌ها در براکت جابه‌جا شد",
      message: `جایگاه دو تیم در براکت دوره لیگ #${p.editionId} جابه‌جا شد.`,
    }),
  },
  "bracket.status_updated": {
    requiredPermission: "brackets.view" as const,
    action: "status_change" as const,
    entityType: "BRACKET",
    render: (p: { editionId: number; status: "DRAFT" | "PUBLISHED" }) => ({
      title:
        p.status === "PUBLISHED"
          ? "براکت منتشر شد"
          : "براکت به پیش‌نویس بازگشت",
      message: `وضعیت براکت دوره لیگ #${p.editionId} به ${p.status === "PUBLISHED" ? "منتشرشده" : "پیش‌نویس"} تغییر کرد.`,
    }),
  },
  "bracket.deleted": {
    requiredPermission: "brackets.view" as const,
    action: "delete" as const,
    entityType: "BRACKET",
    render: (p: { editionId: number }) => ({
      title: "براکت حذف شد",
      message: `براکت دوره لیگ #${p.editionId} حذف شد.`,
    }),
  },

  // ── Staff Invites & Members (RBAC) ──────────────────────────────────────
  "organizer_invite.sent": {
    requiredPermission: "organizer.members.view" as const,
    action: "invite" as const,
    entityType: "ORGANIZER_MEMBER_INVITE",
    render: (p: { userName: string; roleNames: string[] }) => ({
      title: "دعوت‌نامه همکاری ارسال شد",
      message: `دعوت‌نامه همکاری برای «${p.userName}» با نقش‌های (${p.roleNames.join("، ")}) ارسال شد.`,
    }),
  },
  "organizer_invite.accepted": {
    requiredPermission: "organizer.members.view" as const,
    action: "accept" as const,
    entityType: "ORGANIZER_MEMBER_INVITE",
    render: (p: { userName: string }) => ({
      title: "دعوت‌نامه همکاری پذیرفته شد",
      message: `«${p.userName}» دعوت‌نامه همکاری را پذیرفت و به تیم برگزارکننده پیوست.`,
    }),
  },
  "organizer_invite.rejected": {
    requiredPermission: "organizer.members.view" as const,
    action: "reject" as const,
    entityType: "ORGANIZER_MEMBER_INVITE",
    render: (p: { userName: string; responseNote?: string | null }) => ({
      title: "دعوت‌نامه همکاری رد شد",
      message: p.responseNote
        ? `«${p.userName}» دعوت‌نامه همکاری را رد کرد. دلیل: ${p.responseNote}`
        : `«${p.userName}» دعوت‌نامه همکاری را رد کرد.`,
    }),
  },
  "organizer_invite.canceled": {
    requiredPermission: "organizer.members.view" as const,
    action: "cancel" as const,
    entityType: "ORGANIZER_MEMBER_INVITE",
    render: (p: { userName: string }) => ({
      title: "دعوت‌نامه همکاری لغو شد",
      message: `دعوت‌نامه همکاری برای «${p.userName}» لغو شد.`,
    }),
  },
  "organizer_invite.expired": {
    requiredPermission: "organizer.members.view" as const,
    action: "status_change" as const,
    entityType: "ORGANIZER_MEMBER_INVITE",
    render: (p: { userName: string }) => ({
      title: "دعوت‌نامه همکاری منقضی شد",
      message: `دعوت‌نامه همکاری ارسال‌شده برای «${p.userName}» به دلیل پایان مهلت منقضی شد.`,
    }),
  },
  "organizer_member.roles_updated": {
    requiredPermission: "organizer.members.view" as const,
    action: "permission_change" as const,
    entityType: "ORGANIZER_MEMBER",
    render: (p: { userName: string; roleNames: string[] }) => ({
      title: "نقش‌های همکار ویرایش شد",
      message: `نقش‌های همکار «${p.userName}» به (${p.roleNames.join("، ")}) تغییر یافت.`,
    }),
  },
  "organizer_member.status_updated": {
    requiredPermission: "organizer.members.view" as const,
    action: "status_change" as const,
    entityType: "ORGANIZER_MEMBER",
    render: (p: { userName: string; status: "ACTIVE" | "SUSPENDED" }) => ({
      title: "وضعیت همکار تغییر کرد",
      message: `وضعیت همکاری «${p.userName}» به ${p.status === "ACTIVE" ? "فعال" : "معلق"} تغییر یافت.`,
    }),
  },
  "organizer_member.removed": {
    requiredPermission: "organizer.members.view" as const,
    action: "delete" as const,
    entityType: "ORGANIZER_MEMBER",
    render: (p: { userName: string }) => ({
      title: "همکار حذف شد",
      message: `«${p.userName}» از تیم برگزارکننده حذف شد.`,
    }),
  },
  "organizer_member.left": {
    requiredPermission: "organizer.members.view" as const,
    action: "delete" as const,
    entityType: "ORGANIZER_MEMBER",
    render: (p: { userName: string }) => ({
      title: "خروج همکار از برگزارکننده",
      message: `«${p.userName}» به‌صورت داوطلبانه از تیم برگزارکننده خارج شد.`,
    }),
  },
  "organizer_member.ownership_transferred": {
    requiredPermission: "organizer.members.view" as const,
    action: "permission_change" as const,
    entityType: "ORGANIZER",
    render: (p: { newOwnerName: string }) => ({
      title: "مالکیت برگزارکننده منتقل شد",
      message: `مالکیت برگزارکننده به «${p.newOwnerName}» منتقل شد.`,
    }),
  },
  "organizer_role.created": {
    requiredPermission: "organizer.roles.view" as const,
    action: "create" as const,
    entityType: "ORGANIZER_ROLE",
    render: (p: { roleName: string }) => ({
      title: "نقش جدید برگزارکننده ایجاد شد",
      message: `نقش «${p.roleName}» در برگزارکننده ایجاد شد.`,
    }),
  },
  "organizer_role.updated": {
    requiredPermission: "organizer.roles.view" as const,
    action: "update" as const,
    entityType: "ORGANIZER_ROLE",
    render: (p: { roleName: string }) => ({
      title: "نقش برگزارکننده ویرایش شد",
      message: `اطلاعات یا دسترسی‌های نقش «${p.roleName}» به‌روزرسانی شد.`,
    }),
  },
  "organizer_role.deleted": {
    requiredPermission: "organizer.roles.view" as const,
    action: "delete" as const,
    entityType: "ORGANIZER_ROLE",
    render: (p: { roleId: number }) => ({
      title: "نقش برگزارکننده حذف شد",
      message: `نقش با شناسه #${p.roleId} از برگزارکننده حذف شد.`,
    }),
  },
} as const satisfies Record<string, OrganizerTemplateEntry<any>>;

export type OrganizerNotificationType =
  keyof typeof ORGANIZER_NOTIFICATION_TEMPLATES;
export type OrganizerTemplateParams<K extends OrganizerNotificationType> =
  Parameters<(typeof ORGANIZER_NOTIFICATION_TEMPLATES)[K]["render"]>[0];

export const USER_NOTIFICATION_TEMPLATES = {
  // ── Personal account events ─────────────────────────────────────────────
  "user.profile_updated": {
    action: "update" as const,
    entityType: "USER",
    render: (_p?: Record<string, never>) => ({
      title: "پروفایل شما به‌روزرسانی شد",
      message: "اطلاعات حساب کاربری شما با موفقیت ویرایش شد.",
    }),
  },
  "user.password_changed": {
    action: "password_reset" as const,
    entityType: "USER",
    render: (_p?: Record<string, never>) => ({
      title: "رمز عبور شما تغییر کرد",
      message: "رمز عبور حساب کاربری شما با موفقیت تغییر یافت.",
    }),
  },
  "user.password_reset": {
    action: "password_reset" as const,
    entityType: "USER",
    render: (_p?: Record<string, never>) => ({
      title: "رمز عبور شما بازنشانی شد",
      message: "رمز عبور حساب کاربری شما توسط مدیریت تغییر یافت.",
    }),
  },
  "user.restored": {
    action: "restore" as const,
    entityType: "USER",
    render: (_p?: Record<string, never>) => ({
      title: "حساب کاربری شما بازیابی شد",
      message: "حساب کاربری شما مجدداً فعال و بازیابی شد.",
    }),
  },

  // ── Organization events ─────────────────────────────────────────────────
  "organization.manager_assigned": {
    action: "create" as const,
    entityType: "ORGANIZATION",
    render: (p: { orgName: string }) => ({
      title: "انتصاب به عنوان مدیر سازمان",
      message: `شما به عنوان مدیر سازمان «${p.orgName}» ثبت شدید.`,
    }),
  },
  "organization.updated": {
    action: "update" as const,
    entityType: "ORGANIZATION",
    render: (p: { orgName: string }) => ({
      title: "اطلاعات سازمان به‌روزرسانی شد",
      message: `اطلاعات سازمان «${p.orgName}» ویرایش شد.`,
    }),
  },

  // ── Team & Roster events ────────────────────────────────────────────────
  "roster.added_to_team": {
    action: "create" as const,
    entityType: "TEAM",
    render: (p: { teamName: string; role: "COACH" | "PLAYER" }) => ({
      title: "عضویت در تیم جدید",
      message: `شما به عنوان ${p.role === "COACH" ? "مربی" : "بازیکن"} به راستر تیم «${p.teamName}» اضافه شدید.`,
    }),
  },
  "roster.updated_in_team": {
    action: "update" as const,
    entityType: "TEAM",
    render: (p: { teamName: string }) => ({
      title: "ویرایش اطلاعات عضویت در تیم",
      message: `اطلاعات عضویت شما در راستر تیم «${p.teamName}» به‌روزرسانی شد.`,
    }),
  },
  "roster.removed_from_team": {
    action: "delete" as const,
    entityType: "TEAM",
    render: (p: { teamName: string }) => ({
      title: "حذف از راستر تیم",
      message: `عضویت شما در راستر تیم «${p.teamName}» لغو شد.`,
    }),
  },
  "roster.member_left": {
    action: "delete" as const,
    entityType: "TEAM",
    channels: ["in_app", "push"] as const,
    render: (p: {
      userName: string;
      teamName: string;
      role: "COACH" | "PLAYER";
      isHeadCoach?: boolean;
    }) => ({
      title: "خروج عضو از تیم",
      message: `«${p.userName}» از سمت ${formatMembershipRoleFa(p.role, p.isHeadCoach)} در تیم «${p.teamName}» خارج شد.`,
    }),
  },

  // ── League Team & League Roster events ──────────────────────────────────
  "league_team.registered": {
    action: "create" as const,
    entityType: "LEAGUE_EDITION",
    render: (p: { teamName: string; leagueName: string }) => ({
      title: "ثبت‌نام تیم در لیگ",
      message: `تیم «${p.teamName}» در لیگ «${p.leagueName}» ثبت‌نام شد.`,
    }),
  },
  "league_team.unregistered": {
    action: "delete" as const,
    entityType: "LEAGUE_EDITION",
    render: (p: { teamName: string; leagueName: string }) => ({
      title: "حذف تیم از لیگ",
      message: `تیم «${p.teamName}» از لیگ «${p.leagueName}» حذف شد.`,
    }),
  },
  "league_roster.added": {
    action: "create" as const,
    entityType: "LEAGUE_EDITION",
    render: (p: { teamName: string; leagueName: string }) => ({
      title: "افزوده شدن به راستر لیگ",
      message: `نام شما در راستر تیم «${p.teamName}» برای لیگ «${p.leagueName}» ثبت شد.`,
    }),
  },
  "league_roster.removed": {
    action: "delete" as const,
    entityType: "LEAGUE_EDITION",
    render: (p: { teamName: string; leagueName: string }) => ({
      title: "حذف از راستر لیگ",
      message: `نام شما از راستر تیم «${p.teamName}» در لیگ «${p.leagueName}» حذف شد.`,
    }),
  },
  "league_edition.status_updated": {
    action: "status_change" as const,
    entityType: "LEAGUE_EDITION",
    render: (p: { leagueName: string; status: string }) => ({
      title: "تغییر وضعیت لیگ",
      message: `وضعیت لیگ «${p.leagueName}» به «${LEAGUE_STATUS_FA[p.status] ?? p.status}» تغییر کرد.`,
    }),
  },

  // ── Game events (own team & same-group league games) ────────────────────
  "game.scheduled": {
    action: "create" as const,
    entityType: "GAME",
    render: (p: { homeTeam: string; awayTeam: string; isGroupMate?: boolean }) => ({
      title: p.isGroupMate ? "ثبت بازی هم‌گروهی‌ها" : "ثبت بازی جدید تیم شما",
      message: `بازی «${p.homeTeam}» مقابل «${p.awayTeam}» برنامه‌ریزی شد.`,
    }),
  },
  "game.schedule_updated": {
    action: "update" as const,
    entityType: "GAME",
    render: (p: { homeTeam: string; awayTeam: string; isGroupMate?: boolean }) => ({
      title: p.isGroupMate ? "تغییر زمان بازی گروه" : "تغییر زمان بازی تیم شما",
      message: `زمان برگزاری بازی «${p.homeTeam}» مقابل «${p.awayTeam}» به‌روزرسانی شد.`,
    }),
  },
  "game.started": {
    action: "status_change" as const,
    entityType: "GAME",
    render: (p: { homeTeam: string; awayTeam: string; isGroupMate?: boolean }) => ({
      title: p.isGroupMate ? "شروع بازی گروه" : "مسابقه تیم شما شروع شد",
      message: `مسابقه «${p.homeTeam}» مقابل «${p.awayTeam}» هم‌اکنون در حال برگزاری است.`,
    }),
  },
  "game.canceled": {
    action: "status_change" as const,
    entityType: "GAME",
    render: (p: { homeTeam: string; awayTeam: string; isGroupMate?: boolean }) => ({
      title: p.isGroupMate ? "لغو بازی گروه" : "مسابقه تیم شما لغو شد",
      message: `مسابقه «${p.homeTeam}» مقابل «${p.awayTeam}» لغو شد.`,
    }),
  },
  "game.finished": {
    action: "result" as const,
    entityType: "GAME",
    render: (p: {
      homeTeam: string;
      awayTeam: string;
      homeScore: number;
      awayScore: number;
      isGroupMate?: boolean;
    }) => ({
      title: p.isGroupMate ? "نتیجه بازی گروه ثبت شد" : "نتیجه بازی تیم شما ثبت شد",
      message: `بازی «${p.homeTeam}» (${p.homeScore}) - «${p.awayTeam}» (${p.awayScore}) به پایان رسید.`,
    }),
  },

  // ── Team Membership Requests ────────────────────────────────────────────
  "team_request.received": {
    action: "invite" as const,
    entityType: "MEMBERSHIP_REQUEST",
    channels: ["in_app", "push", "sms"] as const,
    smsTemplate: "team-invite",
    render: (p: {
      teamName: string;
      role: "COACH" | "PLAYER";
      isHeadCoach?: boolean;
    }) => ({
      title: "درخواست جدید عضویت در تیم",
      message: `شما به عنوان ${formatMembershipRoleFa(p.role, p.isHeadCoach)} به تیم «${p.teamName}» دعوت شده‌اید.`,
    }),
  },
  "team_request.accepted": {
    action: "accept" as const,
    entityType: "MEMBERSHIP_REQUEST",
    channels: ["in_app", "push"] as const,
    render: (p: {
      userName: string;
      teamName: string;
      role: "COACH" | "PLAYER";
      isHeadCoach?: boolean;
      jerseyCleared?: boolean;
    }) => ({
      title: "درخواست عضویت پذیرفته شد",
      message: p.jerseyCleared
        ? `«${p.userName}» درخواست عضویت به عنوان ${formatMembershipRoleFa(p.role, p.isHeadCoach)} در تیم «${p.teamName}» را پذیرفت (شماره پیراهن پیشنهادی قبلاً اشغال شده بود و بدون شماره ثبت شد).`
        : `«${p.userName}» درخواست عضویت به عنوان ${formatMembershipRoleFa(p.role, p.isHeadCoach)} در تیم «${p.teamName}» را پذیرفت.`,
    }),
  },
  "team_request.rejected": {
    action: "reject" as const,
    entityType: "MEMBERSHIP_REQUEST",
    channels: ["in_app", "push"] as const,
    render: (p: {
      userName: string;
      teamName: string;
      role: "COACH" | "PLAYER";
      isHeadCoach?: boolean;
    }) => ({
      title: "درخواست عضویت رد شد",
      message: `«${p.userName}» درخواست عضویت به عنوان ${formatMembershipRoleFa(p.role, p.isHeadCoach)} در تیم «${p.teamName}» را رد کرد.`,
    }),
  },
  "team_request.canceled": {
    action: "cancel" as const,
    entityType: "MEMBERSHIP_REQUEST",
    channels: ["in_app"] as const,
    render: (p: {
      teamName: string;
      role: "COACH" | "PLAYER";
      isHeadCoach?: boolean;
    }) => ({
      title: "درخواست عضویت لغو شد",
      message: `درخواست عضویت شما به عنوان ${formatMembershipRoleFa(p.role, p.isHeadCoach)} در تیم «${p.teamName}» لغو شد.`,
    }),
  },

  // ── League Registration Requests & Roster Deadlines ─────────────────────
  "league_registration.approved": {
    action: "accept" as const,
    entityType: "LEAGUE_REGISTRATION_REQUEST",
    channels: ["in_app", "push"] as const,
    render: (p: { teamName: string; leagueName: string }) => ({
      title: "درخواست ثبت‌نام در لیگ تایید شد",
      message: `درخواست ثبت‌نام تیم «${p.teamName}» در دوره «${p.leagueName}» تایید و تیم شما در لیگ ثبت شد.`,
    }),
  },
  "league_registration.rejected": {
    action: "reject" as const,
    entityType: "LEAGUE_REGISTRATION_REQUEST",
    channels: ["in_app", "push"] as const,
    render: (p: {
      teamName: string;
      leagueName: string;
      responseNote?: string | null;
    }) => ({
      title: "درخواست ثبت‌نام در لیگ رد شد",
      message: p.responseNote
        ? `درخواست ثبت‌نام تیم «${p.teamName}» در دوره «${p.leagueName}» رد شد. دلیل: ${p.responseNote}`
        : `درخواست ثبت‌نام تیم «${p.teamName}» در دوره «${p.leagueName}» رد شد.`,
    }),
  },
  "league_registration.expired": {
    action: "status_change" as const,
    entityType: "LEAGUE_REGISTRATION_REQUEST",
    channels: ["in_app"] as const,
    render: (p: { teamName: string; leagueName: string }) => ({
      title: "درخواست ثبت‌نام در لیگ منقضی شد",
      message: `درخواست ثبت‌نام تیم «${p.teamName}» در دوره «${p.leagueName}» به دلیل بسته شدن ثبت‌نام منقضی شد.`,
    }),
  },
  "league_invite.received": {
    action: "invite" as const,
    entityType: "LEAGUE_REGISTRATION_REQUEST",
    channels: ["in_app", "push"] as const,
    render: (p: { teamName: string; leagueName: string }) => ({
      title: "دعوت‌نامه جدید شرکت در لیگ",
      message: `تیم «${p.teamName}» برای شرکت در دوره «${p.leagueName}» دعوت شده است.`,
    }),
  },
  "league_invite.canceled": {
    action: "cancel" as const,
    entityType: "LEAGUE_REGISTRATION_REQUEST",
    channels: ["in_app"] as const,
    render: (p: { teamName: string; leagueName: string }) => ({
      title: "دعوت‌نامه لیگ لغو شد",
      message: `دعوت‌نامه حضور تیم «${p.teamName}» در دوره «${p.leagueName}» توسط برگزارکننده لغو شد.`,
    }),
  },
  "league_invite.expired": {
    action: "status_change" as const,
    entityType: "LEAGUE_REGISTRATION_REQUEST",
    channels: ["in_app"] as const,
    render: (p: { teamName: string; leagueName: string }) => ({
      title: "دعوت‌نامه لیگ منقضی شد",
      message: `دعوت‌نامه حضور تیم «${p.teamName}» در دوره «${p.leagueName}» به دلیل بسته شدن ثبت‌نام منقضی شد.`,
    }),
  },
  "league_roster.deadline_reminder_48h": {
    action: "update" as const,
    entityType: "LEAGUE_EDITION",
    channels: ["in_app", "push"] as const,
    render: (p: {
      teamName: string;
      leagueName: string;
      currentPlayers: number;
      minPlayers: number;
    }) => ({
      title: "یادآوری مهلت ثبت ترکیب (۴۸ ساعت باقی‌مانده)",
      message: `کمتر از ۴۸ ساعت تا پایان مهلت ثبت ترکیب تیم «${p.teamName}» در دوره «${p.leagueName}» باقی مانده است (${p.currentPlayers} از ${p.minPlayers} بازیکن).`,
    }),
  },
  "league_roster.deadline_reminder_24h": {
    action: "update" as const,
    entityType: "LEAGUE_EDITION",
    channels: ["in_app", "push"] as const,
    render: (p: {
      teamName: string;
      leagueName: string;
      currentPlayers: number;
      minPlayers: number;
    }) => ({
      title: "یادآوری مهلت ثبت ترکیب (۲۴ ساعت باقی‌مانده)",
      message: `کمتر از ۲۴ ساعت تا پایان مهلت ثبت ترکیب تیم «${p.teamName}» در دوره «${p.leagueName}» باقی مانده است (${p.currentPlayers} از ${p.minPlayers} بازیکن).`,
    }),
  },
  "league_roster.deadline_incomplete": {
    action: "status_change" as const,
    entityType: "LEAGUE_EDITION",
    channels: ["in_app", "push"] as const,
    render: (p: {
      teamName: string;
      leagueName: string;
      currentPlayers: number;
      minPlayers: number;
    }) => ({
      title: "ناقص بودن راستر پس از پایان مهلت",
      message: `مهلت ثبت ترکیب دوره «${p.leagueName}» به پایان رسید اما راستر تیم «${p.teamName}» کامل نشده است (${p.currentPlayers} از ${p.minPlayers} بازیکن). لطفاً با ادمین هماهنگ کنید.`,
    }),
  },

  // ── Organizer Staff Invites & Memberships ───────────────────────────────
  "organizer_invite.received": {
    action: "invite" as const,
    entityType: "ORGANIZER_MEMBER_INVITE",
    channels: ["in_app", "push"] as const,
    render: (p: { organizerName: string; roleNames: string[] }) => ({
      title: "دعوت‌نامه همکاری با برگزارکننده",
      message: `شما به عنوان (${p.roleNames.join("، ")}) به تیم برگزارکننده «${p.organizerName}» دعوت شده‌اید.`,
    }),
  },
  "organizer_invite.canceled": {
    action: "cancel" as const,
    entityType: "ORGANIZER_MEMBER_INVITE",
    channels: ["in_app"] as const,
    render: (p: { organizerName: string }) => ({
      title: "دعوت‌نامه همکاری لغو شد",
      message: `دعوت‌نامه همکاری ارسال‌شده از طرف «${p.organizerName}» لغو شد.`,
    }),
  },
  "organizer_invite.expired": {
    action: "status_change" as const,
    entityType: "ORGANIZER_MEMBER_INVITE",
    channels: ["in_app"] as const,
    render: (p: { organizerName: string }) => ({
      title: "دعوت‌نامه همکاری منقضی شد",
      message: `دعوت‌نامه همکاری ارسال‌شده از طرف «${p.organizerName}» به دلیل پایان مهلت منقضی شد.`,
    }),
  },
  "organizer_member.roles_updated": {
    action: "permission_change" as const,
    entityType: "ORGANIZER_MEMBER",
    channels: ["in_app"] as const,
    render: (p: { organizerName: string; roleNames: string[] }) => ({
      title: "تغییر نقش‌های همکاری",
      message: `نقش‌های شما در برگزارکننده «${p.organizerName}» به (${p.roleNames.join("، ")}) تغییر یافت.`,
    }),
  },
  "organizer_member.status_updated": {
    action: "status_change" as const,
    entityType: "ORGANIZER_MEMBER",
    channels: ["in_app"] as const,
    render: (p: { organizerName: string; status: "ACTIVE" | "SUSPENDED" }) => ({
      title: "تغییر وضعیت همکاری",
      message: `وضعیت عضویت شما در برگزارکننده «${p.organizerName}» به ${p.status === "ACTIVE" ? "فعال" : "معلق"} تغییر یافت.`,
    }),
  },
  "organizer_member.removed": {
    action: "delete" as const,
    entityType: "ORGANIZER_MEMBER",
    channels: ["in_app"] as const,
    render: (p: { organizerName: string }) => ({
      title: "حذف از تیم برگزارکننده",
      message: `عضویت شما در تیم برگزارکننده «${p.organizerName}» حذف شد.`,
    }),
  },
  "organizer_member.ownership_transferred": {
    action: "permission_change" as const,
    entityType: "ORGANIZER",
    channels: ["in_app", "push"] as const,
    render: (p: { organizerName: string }) => ({
      title: "انتقال مالکیت برگزارکننده",
      message: `مالکیت برگزارکننده «${p.organizerName}» به شما منتقل شد.`,
    }),
  },
} as const;

export type UserNotificationType = keyof typeof USER_NOTIFICATION_TEMPLATES;
export type UserTemplateParams<K extends UserNotificationType> = Parameters<
  (typeof USER_NOTIFICATION_TEMPLATES)[K]["render"]
>[0];
