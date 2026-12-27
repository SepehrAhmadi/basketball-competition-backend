import { makeAdvisory, type Advisory } from "../../../../shared/advisory.ts";
import { messages } from "../../../../language/message.ts";
import type {
  ApproveLockCode,
  CancelLockCode,
  RegistrationIssueCode,
  RegistrationIssueDescriptor,
  RejectLockCode,
} from "./league-registration-request.rules.ts";

const APPROVE_LOCK_MESSAGES: Record<ApproveLockCode, string> = {
  NOT_PENDING: messages.advisory.leagueRegistrationRequest.notPending,
  EDITION_STATUS_CLOSED:
    messages.advisory.leagueRegistrationRequest.editionStatusClosed,
  WINDOW_CLOSED: messages.advisory.leagueRegistrationRequest.windowClosed,
  CAPACITY_FULL: messages.advisory.leagueRegistrationRequest.capacityFull,
  TEAM_NOT_ACTIVE: messages.advisory.leagueRegistrationRequest.teamNotActive,
  ORG_NOT_ACTIVE: messages.advisory.leagueRegistrationRequest.orgNotActive,
  NO_SEASON_ROSTER: messages.advisory.leagueRegistrationRequest.noSeasonRoster,
  ALREADY_REGISTERED:
    messages.advisory.leagueRegistrationRequest.alreadyRegistered,
};

const CANCEL_LOCK_MESSAGES: Record<CancelLockCode, string> = {
  NOT_PENDING: messages.advisory.leagueRegistrationRequest.notPending,
  WRONG_DIRECTION:
    messages.advisory.leagueRegistrationRequest.directionNotCancelable,
};

export type ReviewLockCode = ApproveLockCode | "WRONG_DIRECTION";

export function buildApproveLock(
  code: ApproveLockCode | null,
): Advisory<ApproveLockCode> | null {
  if (code === null) return null;
  return makeAdvisory(code, "BLOCKER", APPROVE_LOCK_MESSAGES[code]);
}

export function buildRejectLock(
  code: RejectLockCode | null,
): Advisory<RejectLockCode> | null {
  if (code === null) return null;
  return makeAdvisory(
    code,
    "BLOCKER",
    messages.advisory.leagueRegistrationRequest.notPending,
  );
}

export function buildCancelLock(
  code: CancelLockCode | null,
): Advisory<CancelLockCode> | null {
  if (code === null) return null;
  return makeAdvisory(code, "BLOCKER", CANCEL_LOCK_MESSAGES[code]);
}

export function buildDirectionNotReviewableLock(): Advisory<"WRONG_DIRECTION"> {
  return makeAdvisory(
    "WRONG_DIRECTION",
    "BLOCKER",
    messages.advisory.leagueRegistrationRequest.directionNotReviewable,
  );
}

const ISSUE_MESSAGES: Record<RegistrationIssueCode, string> = {
  AGE_CATEGORY_MISMATCH:
    messages.advisory.leagueRegistrationRequest.ageCategoryMismatch,
  NO_ELIGIBLE_PLAYERS:
    messages.advisory.leagueRegistrationRequest.noEligiblePlayers,
};

export function buildRegistrationIssues(
  descriptors: readonly RegistrationIssueDescriptor[],
): Advisory<RegistrationIssueCode>[] {
  return descriptors.map((d) =>
    makeAdvisory(d.code, "WARNING", ISSUE_MESSAGES[d.code], d.params),
  );
}
