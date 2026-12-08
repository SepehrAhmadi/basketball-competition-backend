import { todayInTehran } from "../../../utils/date.util.ts";

export type SeasonLockCode = "IN_USE";

export function isSeasonEditable(
  season: { isActive: boolean; endDate: Date },
  now: Date = new Date(),
): boolean {
  if (!season.isActive) return false;
  const endDay = season.endDate.toISOString().slice(0, 10);
  return todayInTehran(now) <= endDay;
}

export function evaluateSeasonDelete(input: { inUse: boolean }):
  | { allowed: true }
  | { allowed: false; reason: SeasonLockCode } {
  return input.inUse ? { allowed: false, reason: "IN_USE" } : { allowed: true };
}

export function evaluateSeasonStatusChange(input: {
  to: boolean;
  inUse: boolean;
}): { allowed: true } | { allowed: false; reason: SeasonLockCode } {
  if (!input.to && input.inUse) return { allowed: false, reason: "IN_USE" };
  return { allowed: true };
}