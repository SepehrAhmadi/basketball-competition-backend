import "./swagger/zod-extend.ts";
import "dotenv/config";
import "./config/env.config.ts";
import http from "node:http";
import app from "./app.ts";
import logger from "./logger/logger.ts";
import { registerProcessHandlers } from "./logger/processHandlers.ts";
import { initSocket } from "./realtime/socket.server.ts";
import { startLeagueEditionLifecycleJob } from "./modules/leagues/editions/lib/league-edition.lifecycle.ts";
import { startMembershipRequestLifecycleJob } from "./modules/requests/membership/lib/membership-request.lifecycle.ts";
import { startLeagueRegistrationRequestLifecycleJob } from "./modules/requests/league-registration/lib/league-registration-request.lifecycle.ts";

const PORT = process.env.PORT || 8081;

const server = http.createServer(app);
initSocket(server);
registerProcessHandlers(server);

server.listen(PORT, () => {
  logger.info(
    { port: PORT, env: process.env.NODE_ENV || "develop" },
    `Server running on port ${PORT}`,
  );
});

// Lifecycle (single description lives in league-edition.lifecycle.ts): REGISTRATION
// always carries a today-or-future deadline; once it passes, the job below
// promotes to ACTIVE when requirements hold (≥2 teams, each with ≥1 player).
// Reads never write. Status changes follow the leagues.update permission and
// the game and team rules.
const LEAGUE_LIFECYCLE_INTERVAL_MS = 90 * 1000;
startLeagueEditionLifecycleJob(LEAGUE_LIFECYCLE_INTERVAL_MS);

const MEMBERSHIP_REQUEST_LIFECYCLE_INTERVAL_MS = 5 * 60 * 1000;
startMembershipRequestLifecycleJob(MEMBERSHIP_REQUEST_LIFECYCLE_INTERVAL_MS);
startLeagueRegistrationRequestLifecycleJob(MEMBERSHIP_REQUEST_LIFECYCLE_INTERVAL_MS);
