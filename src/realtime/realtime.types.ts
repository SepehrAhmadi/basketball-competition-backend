import type {
  AdminLevel,
  GameEventType,
  GameResultType,
  GameStatus,
  NotificationScope,
  Role,
} from "../prisma/generated/prisma/enums.ts";
import type { Permission } from "../shared/permissions/legacy.permissions.ts";
import type { OrganizerPermission } from "../shared/permissions/organizer.permissions.ts";
import type { PlatformPermission } from "../shared/permissions/platform.permissions.ts";
import type { toPublicScoresheet } from "../modules/competition/player-stats/lib/stats.mapper.ts";

export type PublicScoresheet = ReturnType<typeof toPublicScoresheet>;

export interface SocketUserData {
  userId: number;
  roles: Role[];
  adminLevel: AdminLevel | null;
  permissions: Permission[];
}

export interface SocketOrganizerData {
  organizerId: number;
  isOwner: boolean;
  permissions: OrganizerPermission[];
}

export interface SocketPlatformAdminData {
  platformAdminId: number;
  isSuperAdmin: boolean;
  permissions: PlatformPermission[];
}

export interface SocketData {
  user: SocketUserData | null;
  organizer: SocketOrganizerData | null;
  platformAdmin: SocketPlatformAdminData | null;
}

export type LiveScoresheetUpdateReason =
  | "EVENT_RECORDED"
  | "EVENT_DELETED"
  | "LINEUP_UPDATED"
  | "PERIOD_CHANGED"
  | "GAME_FINISHED"
  | "STATS_SAVED"
  | "STATUS_CHANGED"
  | "RESULT_ENTERED"
  | "RESULT_CLEARED";

export interface LiveEventItem {
  id: number;
  period: number;
  periodLabel: string;
  leagueTeamId: number;
  leagueTeamMemberId: number;
  jerseyNumber: number | null;
  playerName: string;
  eventType: GameEventType;
  pointsDelta: number;
  createdAt: string;
}

export interface LiveScoresheetPayload {
  gameId: number;
  leagueEditionId: number;
  reason: LiveScoresheetUpdateReason;
  scoresheet: PublicScoresheet;
  latestEvent?: LiveEventItem | null;
  timestamp: string;
}

export interface LiveGameSummaryPayload {
  gameId: number;
  leagueEditionId: number;
  status: GameStatus;
  currentPeriod: number | null;
  homeScore: number | null;
  awayScore: number | null;
  resultType: GameResultType | null;
  timestamp: string;
}

export interface NotificationPayload {
  id: number;
  scope: NotificationScope;
  organizerId: number | null;
  type: string;
  action: string;
  requiredPermission: string | null;
  actorUserId: number | null;
  actorName: string | null;
  entityType: string | null;
  entityId: number | null;
  title: string;
  message: string;
  metadata: Record<string, unknown> | null;
  isRead: boolean;
  createdAt: string;
}

export interface ClientToServerEvents {
  "game:subscribe": (
    gameId: number,
    ack?: (res: { ok: boolean; error?: string }) => void,
  ) => void;
  "game:unsubscribe": (gameId: number) => void;
  "live-games:subscribe": (ack?: (res: { ok: boolean }) => void) => void;
  "live-games:unsubscribe": () => void;
  "organizer:subscribe": (
    organizerId: number,
    ack?: (res: { ok: boolean; error?: string }) => void,
  ) => void;
  "organizer:unsubscribe": (ack?: (res: { ok: boolean }) => void) => void;
}

export interface ServerToClientEvents {
  "game:scoresheet_updated": (payload: LiveScoresheetPayload) => void;
  "live-games:updated": (payload: LiveGameSummaryPayload) => void;
  "notification:new": (payload: NotificationPayload) => void;
}
