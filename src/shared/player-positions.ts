import type { PlayerPosition } from "../prisma/generated/prisma/enums.ts";

export const PLAYER_POSITION_ORDER = [
  "PG",
  "SG",
  "SF",
  "PF",
  "C",
] as const satisfies readonly PlayerPosition[];

const POSITION_RANK: Record<PlayerPosition, number> = {
  PG: 0,
  SG: 1,
  SF: 2,
  PF: 3,
  C: 4,
};

export function sortPlayerPositions(
  positions: readonly PlayerPosition[],
): PlayerPosition[] {
  return [...new Set(positions)].sort(
    (a, b) => POSITION_RANK[a] - POSITION_RANK[b],
  );
}

export function mapPlayerPositionEntries(
  entries: readonly { position: PlayerPosition }[] | null | undefined,
): PlayerPosition[] {
  if (!entries || entries.length === 0) return [];
  return sortPlayerPositions(entries.map((e) => e.position));
}
