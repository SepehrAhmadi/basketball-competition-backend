import prisma from "../../../../config/db.config.ts";
import AppError from "../../../../utils/appError.ts";
import { messages } from "../../../../language/message.ts";
import {
  editionSummarySelect,
  toEditionSummary,
  type EditionSummaryRow,
} from "../../../leagues/editions/lib/league-edition.mapper.ts";
import {
  evaluateFormatChange,
  getFormatLockReason,
  normalizeFormatInput,
  type FormatInput,
} from "../lib/format.rules.ts";
import { buildFormatLock } from "../lib/format.advisories.ts";

function toFormatResponse(row: EditionSummaryRow, hasGames: boolean) {
  return {
    edition: toEditionSummary(row),
    lock: buildFormatLock(getFormatLockReason(row.status, hasGames)),
  };
}

async function getFormat(leagueEditionId: number) {
  const leagueEdition = await prisma.leagueEdition.findUnique({
    where: { id: leagueEditionId },
    select: editionSummarySelect,
  });
  if (!leagueEdition) throw new AppError(404, messages.error.leagueEdition.notFound);
  const gameCount = await prisma.game.count({ where: { leagueEditionId } });
  return toFormatResponse(leagueEdition, gameCount > 0);
}

async function updateFormat(leagueEditionId: number, input: FormatInput) {
  const existing = await prisma.leagueEdition.findUnique({
    where: { id: leagueEditionId },
    select: editionSummarySelect,
  });
  if (!existing) throw new AppError(404, messages.error.leagueEdition.notFound);
  const gameCount = await prisma.game.count({ where: { leagueEditionId } });
  const lockReason = getFormatLockReason(existing.status, gameCount > 0);
  if (lockReason === "FINISHED")
    throw new AppError(409, messages.error.leagueEdition.finishedLocked);
  if (lockReason === "HAS_GAMES")
    throw new AppError(409, messages.error.leagueFormat.locked);

  const groupCount = await prisma.group.count({ where: { leagueEditionId } });
  const groupCheck = evaluateFormatChange(input.format, groupCount);
  if (!groupCheck.allowed)
    throw new AppError(
      409,
      groupCheck.reason === "HAS_GROUPS"
        ? messages.error.leagueFormat.hasGroups
        : messages.error.leagueFormat.tooManyGroups,
    );

  const data = normalizeFormatInput(input);

  try {
    const updated = await prisma.leagueEdition.update({
      where: { id: leagueEditionId },
      data,
      select: editionSummarySelect,
    });
    return toFormatResponse(updated, false);
  } catch (err: any) {
    if (err?.code === "P2025")
      throw new AppError(404, messages.error.leagueEdition.notFound);
    throw err;
  }
}

export default {
  getFormat,
  updateFormat,
};
