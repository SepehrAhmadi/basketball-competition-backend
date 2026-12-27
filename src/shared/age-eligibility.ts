export type AgeIneligibilityReason = "BIRTH_DATE_MISSING" | "TOO_OLD";

export type AgeEligibilityResult =
  | { ok: true }
  | { ok: false; reason: AgeIneligibilityReason };

/** Checks whether a player's birthDate meets the season/category minBirthDate cutoff. */
export function isPlayerAgeEligible(
  birthDate: Date | null,
  minBirthDate: Date | null,
): AgeEligibilityResult {
  if (!minBirthDate) return { ok: true };
  if (!birthDate) return { ok: false, reason: "BIRTH_DATE_MISSING" };
  if (birthDate.getTime() < minBirthDate.getTime()) {
    return { ok: false, reason: "TOO_OLD" };
  }
  return { ok: true };
}
