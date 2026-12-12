import "./swagger/zod-extend.ts";
import "dotenv/config";
import http from "node:http";
import app from "./app.ts";
import { initSocket } from "./realtime/socket.server.ts";
import { startLeagueEditionLifecycleJob } from "./modules/leagues/editions/lib/league-edition.lifecycle.ts";

const PORT = process.env.PORT || 8081;

const server = http.createServer(app);
initSocket(server);

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

// Lifecycle (single description lives in league-edition.lifecycle.ts): REGISTRATION
// always carries a today-or-future deadline; once it passes, the job below
// promotes to ACTIVE when requirements hold (≥2 teams, each with ≥1 player).
// Reads never write. Status changes follow the leagues.update permission and
// the game and team rules.
const LEAGUE_LIFECYCLE_INTERVAL_MS = 90 * 1000;
startLeagueEditionLifecycleJob(LEAGUE_LIFECYCLE_INTERVAL_MS);
