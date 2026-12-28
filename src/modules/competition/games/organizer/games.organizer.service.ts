import gamesAdminService from "../admin/games.admin.service.ts";
import type { GamesListQuery } from "../lib/games.queries.ts";
import type { ResultInput } from "../lib/games.rules.ts";
import { organizerScope } from "../../../../authz/tenant-scope.ts";

interface CreateGameInput {
  bracketSeriesId?: number | null;
  homeLeagueTeamId: number;
  awayLeagueTeamId: number;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  rescheduledFromGameId?: number | null;
}

function listGames(
  organizerId: number,
  editionId: number,
  query: GamesListQuery,
) {
  return gamesAdminService.listGames(
    editionId,
    query,
    organizerScope(organizerId),
  );
}

function getGame(organizerId: number, editionId: number, gameId: number) {
  return gamesAdminService.getGame(
    editionId,
    gameId,
    organizerScope(organizerId),
  );
}

function createGame(
  organizerId: number,
  editionId: number,
  input: CreateGameInput,
) {
  return gamesAdminService.createGame(
    editionId,
    input,
    organizerScope(organizerId),
  );
}

function updateSchedule(
  organizerId: number,
  editionId: number,
  gameId: number,
  input: { scheduledDate?: string | null; scheduledTime?: string | null },
) {
  return gamesAdminService.updateSchedule(
    editionId,
    gameId,
    input,
    organizerScope(organizerId),
  );
}

function updateStatus(
  organizerId: number,
  editionId: number,
  gameId: number,
  input: { status: "LIVE" | "CANCELED"; cancelReason?: string | null },
) {
  return gamesAdminService.updateStatus(
    editionId,
    gameId,
    input,
    organizerScope(organizerId),
  );
}

function enterResult(
  organizerId: number,
  editionId: number,
  gameId: number,
  input: ResultInput,
) {
  return gamesAdminService.enterResult(
    editionId,
    gameId,
    input,
    organizerScope(organizerId),
  );
}

function clearResult(organizerId: number, editionId: number, gameId: number) {
  return gamesAdminService.clearResult(
    editionId,
    gameId,
    organizerScope(organizerId),
  );
}

function deleteGame(organizerId: number, editionId: number, gameId: number) {
  return gamesAdminService.deleteGame(
    editionId,
    gameId,
    organizerScope(organizerId),
  );
}

export default {
  listGames,
  getGame,
  createGame,
  updateSchedule,
  updateStatus,
  enterResult,
  clearResult,
  deleteGame,
};
