import { getIO } from "./socket.server.ts";
import { createModuleLogger } from "../logger/logger.ts";
import { gameRoom, LIVE_GAMES_ROOM } from "./realtime.rooms.ts";

const socketLogger = createModuleLogger("socket");
import type {
  LiveGameSummaryPayload,
  LiveScoresheetPayload,
} from "./realtime.types.ts";

export function hasGameLiveSubscribers(gameId: number): boolean {
  const server = getIO();
  if (!server) return false;
  const room = server.sockets.adapter.rooms.get(gameRoom(gameId));
  return Boolean(room && room.size > 0);
}

export function hasLiveGamesListSubscribers(): boolean {
  const server = getIO();
  if (!server) return false;
  const room = server.sockets.adapter.rooms.get(LIVE_GAMES_ROOM);
  return Boolean(room && room.size > 0);
}

export function emitGameScoresheetUpdated(
  payload: LiveScoresheetPayload,
): void {
  const server = getIO();
  if (!server) return;

  try {
    server
      .to(gameRoom(payload.gameId))
      .emit("game:scoresheet_updated", payload);
  } catch (err) {
    socketLogger.error(
      { err, gameId: payload.gameId },
      "emitGameScoresheetUpdated failed",
    );
  }
}

export function emitLiveGameSummaryUpdated(
  payload: LiveGameSummaryPayload,
): void {
  const server = getIO();
  if (!server) return;

  try {
    server.to(LIVE_GAMES_ROOM).emit("live-games:updated", payload);
  } catch (err) {
    socketLogger.error(
      { err, gameId: payload.gameId },
      "emitLiveGameSummaryUpdated failed",
    );
  }
}
