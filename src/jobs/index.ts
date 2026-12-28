import { createModuleLogger } from "../logger/logger.ts";
import {
  advanceExpiredRegistrations,
  processPreDeadlineRosterReminders,
} from "../modules/leagues/editions/lib/league-edition.lifecycle.ts";
import { expireStaleLeagueRegistrationRequests } from "../modules/requests/league-registration/lib/league-registration-request.lifecycle.ts";
import { expireStaleMembershipRequests } from "../modules/requests/membership/lib/membership-request.lifecycle.ts";
import organizerInviteRequestsService from "../modules/requests/organizer-invite/organizer-invite-requests.service.ts";
import { cleanupExpiredSessions } from "../modules/people/auth/lib/auth.session.ts";
import { cleanupExpiredOtpCodes } from "../modules/people/auth/lib/auth.otp.ts";
import { JobScheduler } from "./jobScheduler.ts";

const jobsLogger = createModuleLogger("jobs");

const LEAGUE_LIFECYCLE_INTERVAL_MS = 90 * 1000;
const REQUEST_LIFECYCLE_INTERVAL_MS = 5 * 60 * 1000;
const SESSION_CLEANUP_INTERVAL_MS = 6 * 60 * 60 * 1000;

// Lifecycle (single description lives in league-edition.lifecycle.ts): REGISTRATION
// always carries a today-or-future deadline; once it passes, the job below
// promotes to ACTIVE when requirements hold (≥2 teams, each with ≥1 player).
// Reads never write. Status changes follow the leagues.update permission and
// the game and team rules.
const scheduler = new JobScheduler([
  {
    name: "league-edition.pre-deadline-reminders",
    intervalMs: LEAGUE_LIFECYCLE_INTERVAL_MS,
    initialDelayMs: 2_000,
    run: () => processPreDeadlineRosterReminders(),
  },
  {
    name: "league-edition.advance-expired-registrations",
    intervalMs: LEAGUE_LIFECYCLE_INTERVAL_MS,
    initialDelayMs: 5_000,
    run: () => advanceExpiredRegistrations(),
  },
  {
    name: "membership-request.expire-stale",
    intervalMs: REQUEST_LIFECYCLE_INTERVAL_MS,
    initialDelayMs: 10_000,
    run: () => expireStaleMembershipRequests(),
  },
  {
    name: "league-registration-request.expire-stale",
    intervalMs: REQUEST_LIFECYCLE_INTERVAL_MS,
    initialDelayMs: 15_000,
    run: () => expireStaleLeagueRegistrationRequests(),
  },
  {
    name: "organizer-invite.expire-stale",
    intervalMs: REQUEST_LIFECYCLE_INTERVAL_MS,
    initialDelayMs: 20_000,
    run: () => organizerInviteRequestsService.expireStaleOrganizerInvites(),
  },
  {
    name: "user-session.cleanup-expired",
    intervalMs: SESSION_CLEANUP_INTERVAL_MS,
    initialDelayMs: 60_000,
    run: () => cleanupExpiredSessions(),
  },
  {
    name: "otp-code.cleanup-expired",
    intervalMs: SESSION_CLEANUP_INTERVAL_MS,
    initialDelayMs: 90_000,
    run: () => cleanupExpiredOtpCodes(),
  },
]);

export function areBackgroundJobsEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return env.JOBS_ENABLED?.trim().toLowerCase() !== "false";
}

export function startBackgroundJobs(): void {
  if (!areBackgroundJobsEnabled()) {
    jobsLogger.info("Background jobs are disabled via JOBS_ENABLED=false");
    return;
  }

  scheduler.start();
}

export async function stopBackgroundJobs(): Promise<void> {
  await scheduler.stop();
}
