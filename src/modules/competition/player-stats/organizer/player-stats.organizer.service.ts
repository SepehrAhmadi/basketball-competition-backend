import playerStatsAdminService from "../admin/player-stats.admin.service.ts";
import type { StatCounters, StatEventType } from "../lib/stats.rules.ts";
import { organizerScope } from "../../../../authz/tenant-scope.ts";

type UpdateLineupInput =
  | { mode: "SET_STARTERS"; leagueTeamId: number; memberIds: number[] }
  | {
      mode: "SUBSTITUTE";
      leagueTeamId: number;
      outMemberId?: number | null;
      inMemberId: number;
    };

type ManualStatRowInput = StatCounters & {
  leagueTeamMemberId: number;
  isStarter?: boolean;
};

function getScoresheet(organizerId: number, editionId: number, gameId: number) {
  return playerStatsAdminService.getAdminScoresheet(
    editionId,
    gameId,
    undefined,
    organizerScope(organizerId),
  );
}

function updateLineup(
  organizerId: number,
  editionId: number,
  gameId: number,
  input: UpdateLineupInput,
  actorUserId?: number,
) {
  return playerStatsAdminService.updateLineup(
    editionId,
    gameId,
    input,
    actorUserId,
    organizerScope(organizerId),
  );
}

function updatePeriod(
  organizerId: number,
  editionId: number,
  gameId: number,
  period: number,
) {
  return playerStatsAdminService.updatePeriod(
    editionId,
    gameId,
    period,
    organizerScope(organizerId),
  );
}

function recordEvent(
  organizerId: number,
  editionId: number,
  gameId: number,
  input: { leagueTeamMemberId: number; eventType: StatEventType },
  actorUserId?: number,
) {
  return playerStatsAdminService.recordEvent(
    editionId,
    gameId,
    input,
    actorUserId,
    organizerScope(organizerId),
  );
}

function deleteEvent(
  organizerId: number,
  editionId: number,
  gameId: number,
  eventId: number,
) {
  return playerStatsAdminService.deleteEvent(
    editionId,
    gameId,
    eventId,
    organizerScope(organizerId),
  );
}

function finishFromScoresheet(
  organizerId: number,
  editionId: number,
  gameId: number,
  input: { resultNote?: string | null },
) {
  return playerStatsAdminService.finishFromScoresheet(
    editionId,
    gameId,
    input,
    organizerScope(organizerId),
  );
}

function saveManualStats(
  organizerId: number,
  editionId: number,
  gameId: number,
  input: { stats: ManualStatRowInput[] },
) {
  return playerStatsAdminService.saveManualStats(
    editionId,
    gameId,
    input,
    organizerScope(organizerId),
  );
}

export default {
  getScoresheet,
  updateLineup,
  updatePeriod,
  recordEvent,
  deleteEvent,
  finishFromScoresheet,
  saveManualStats,
};
