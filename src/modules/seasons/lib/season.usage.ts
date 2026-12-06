import prisma from "../../../config/db.config.ts";

export async function loadSeasonUsageMap(seasonIds: number[]): Promise<Map<number, boolean>> {
  const usage = new Map(seasonIds.map((seasonId) => [seasonId, false]));
  if (seasonIds.length === 0) return usage;

  const [cutoffs, members] = await Promise.all([
    prisma.ageCategoryCutoff.groupBy({
      by: ["seasonId"],
      where: { seasonId: { in: seasonIds } },
    }),
    prisma.teamSeasonMember.groupBy({
      by: ["seasonId"],
      where: { seasonId: { in: seasonIds } },
    }),
  ]);

  for (const row of [...cutoffs, ...members]) usage.set(row.seasonId, true);
  return usage;
}

export async function loadSeasonUsage(seasonId: number): Promise<boolean> {
  const usage = await loadSeasonUsageMap([seasonId]);
  return usage.get(seasonId) ?? false;
}