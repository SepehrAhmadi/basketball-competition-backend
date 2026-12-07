import prisma from "../../../../config/db.config.ts";
import AppError from "../../../../utils/appError.ts";
import { messages } from "../../../../language/message.ts";
import type { TransactionClient } from "../../../../shared/transaction.ts";
import type {
  BracketCreateDenial,
  BracketDeleteDenial,
  BracketStatusDenial,
  RoundBestOfDenial,
  SlotSwapDenial,
} from "./brackets.rules.ts";
import { bracketInclude, type BracketRow } from "./brackets.queries.ts";

export function throwBracketCreateDenial(reason: BracketCreateDenial | null): void {
  if (reason === null) return;
  switch (reason) {
    case "FINISHED":
      throw new AppError(409, messages.error.leagueEdition.finishedLocked);
    case "LEAGUE_NOT_ACTIVE":
      throw new AppError(409, messages.error.bracket.leagueNotActive);
    case "FORMAT_NOT_SET":
      throw new AppError(409, messages.error.bracket.formatRequired);
    case "ALREADY_EXISTS":
      throw new AppError(409, messages.error.bracket.alreadyExists);
    case "GROUPS_INCOMPLETE":
      throw new AppError(409, messages.error.bracket.groupsIncomplete);
    case "MIN_TEAMS_REQUIRED":
      throw new AppError(409, messages.error.bracket.minTeamsRequired);
  }
}

export function throwBracketDeleteDenial(reason: BracketDeleteDenial | null): void {
  if (reason === null) return;
  switch (reason) {
    case "FINISHED":
      throw new AppError(409, messages.error.leagueEdition.finishedLocked);
    case "LEAGUE_NOT_ACTIVE":
      throw new AppError(409, messages.error.bracket.leagueNotActive);
    case "BRACKET_STARTED":
      throw new AppError(409, messages.error.bracket.started);
  }
}

export function throwBracketStatusDenial(reason: BracketStatusDenial | null): void {
  if (reason === null) return;
  switch (reason) {
    case "FINISHED":
      throw new AppError(409, messages.error.leagueEdition.finishedLocked);
    case "LEAGUE_NOT_ACTIVE":
      throw new AppError(409, messages.error.bracket.leagueNotActive);
    case "BRACKET_STARTED":
      throw new AppError(409, messages.error.bracket.started);
  }
}

export function throwRoundBestOfDenial(reason: RoundBestOfDenial | null): void {
  if (reason === null) return;
  switch (reason) {
    case "FINISHED":
      throw new AppError(409, messages.error.leagueEdition.finishedLocked);
    case "LEAGUE_NOT_ACTIVE":
      throw new AppError(409, messages.error.bracket.leagueNotActive);
    case "ROUND_STARTED":
      throw new AppError(409, messages.error.bracket.roundStarted);
    case "BEST_OF_TOO_SMALL":
      throw new AppError(409, messages.error.bracket.bestOfTooSmall);
  }
}

export function throwSlotSwapDenial(reason: SlotSwapDenial | null): void {
  if (reason === null) return;
  switch (reason) {
    case "FINISHED":
      throw new AppError(409, messages.error.leagueEdition.finishedLocked);
    case "LEAGUE_NOT_ACTIVE":
      throw new AppError(409, messages.error.bracket.leagueNotActive);
    case "SLOT_NOT_INITIAL":
      throw new AppError(409, messages.error.bracket.swapSlotNotInitial);
    case "SERIES_HAS_GAMES":
      throw new AppError(409, messages.error.bracket.swapSeriesHasGames);
  }
}

export async function loadBracketOrNull(
  leagueEditionId: number,
  client: typeof prisma | TransactionClient = prisma,
): Promise<BracketRow | null> {
  return client.bracket.findUnique({
    where: { leagueEditionId },
    include: bracketInclude,
  });
}

export async function loadBracketOrThrow(
  leagueEditionId: number,
  client: typeof prisma | TransactionClient = prisma,
): Promise<BracketRow> {
  const bracket = await loadBracketOrNull(leagueEditionId, client);
  if (!bracket) throw new AppError(404, messages.error.bracket.notFound);
  return bracket;
}
