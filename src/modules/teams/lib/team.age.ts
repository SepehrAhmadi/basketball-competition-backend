import prisma from "../../../config/db.config.ts";
import AppError from "../../../utils/appError.ts";
import { messages } from "../../../language/message.ts";
import { gregorianToJalali } from "../../../utils/date.util.ts";
import { isPlayerAgeEligible } from "../../../shared/age-eligibility.ts";
import type { Advisory } from "../../../shared/advisory.ts";
import {
  buildTeamAgeAdvisory,
  type TeamAgeAdvisoryCode,
} from "./team.advisories.ts";

export async function assertAgeCategoryExists(ageCategoryId: number): Promise<void> {
  const category = await prisma.ageCategory.findUnique({
    where: { id: ageCategoryId },
    select: { id: true },
  });
  if (!category) {
    throw new AppError(404, messages.error.ageCategory.notFound);
  }
}

export async function loadTeamSeasonCutoff(
  ageCategoryId: number | null | undefined,
  seasonId: number,
): Promise<Date | null> {
  if (!ageCategoryId) return null;
  const cutoff = await prisma.ageCategoryCutoff.findUnique({
    where: {
      ageCategoryId_seasonId: { ageCategoryId, seasonId },
    },
    select: { minBirthDate: true },
  });
  return cutoff?.minBirthDate ?? null;
}

export function formatRosterAgeCategory(
  ageCategory: { id: number; name: string } | null,
  minBirthDate: Date | null,
): { id: number; name: string; minBirthDate: string | null } | null {
  if (!ageCategory) return null;
  return {
    id: ageCategory.id,
    name: ageCategory.name,
    minBirthDate: minBirthDate ? gregorianToJalali(minBirthDate) : null,
  };
}

export function evaluatePlayerAgeAdvisory(
  role: string,
  birthDate: Date | null,
  minBirthDate: Date | null,
): Advisory<TeamAgeAdvisoryCode> | null {
  if (role !== "PLAYER" || !minBirthDate) return null;
  const result = isPlayerAgeEligible(birthDate, minBirthDate);
  return result.ok ? null : buildTeamAgeAdvisory(result.reason);
}
