import { Router } from "express";
import rolesRoutes from "./roles/roles.routes.ts";
import coachDegreesRoutes from "./coach-degrees/coach-degrees.routes.ts";
import refereeLevelsRoutes from "./referee-levels/referee-levels.routes.ts";
import playerPositionsRoutes from "./player-positions/player-positions.routes.ts";
import leagueStatusesRoutes from "./league-statuses/league-statuses.routes.ts";
import leagueFormatsRoutes from "./league-formats/league-formats.routes.ts";
import groupRoundTypesRoutes from "./group-round-types/group-round-types.routes.ts";
import gameStatusesRoutes from "./game-statuses/game-statuses.routes.ts";
import gameEventTypesRoutes from "./game-event-types/game-event-types.routes.ts";
import organizerTypesRoutes from "./organizer-types/organizer-types.routes.ts";
import organizerEntityKindsRoutes from "./organizer-entity-kinds/organizer-entity-kinds.routes.ts";

const router = Router();

router.use("/roles", rolesRoutes);
router.use("/coach-degrees", coachDegreesRoutes);
router.use("/referee-levels", refereeLevelsRoutes);
router.use("/player-positions", playerPositionsRoutes);
router.use("/league-statuses", leagueStatusesRoutes);
router.use("/league-formats", leagueFormatsRoutes);
router.use("/group-round-types", groupRoundTypesRoutes);
router.use("/game-statuses", gameStatusesRoutes);
router.use("/game-event-types", gameEventTypesRoutes);
router.use("/organizer-types", organizerTypesRoutes);
router.use("/organizer-entity-kinds", organizerEntityKindsRoutes);

export default router;
