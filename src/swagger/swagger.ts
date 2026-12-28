import { OpenApiGeneratorV3 } from "@asteasolutions/zod-to-openapi";
import { registry } from "./registry.ts";

import "../modules/people/auth/auth.docs.ts";
import "../modules/people/user/user.docs.ts";
import "../modules/people/user/admin/users.admin.docs.ts";
import "../modules/people/players/players.docs.ts";
import "../modules/people/coaches/coaches.docs.ts";
import "../modules/people/referees/referees.docs.ts";
import "../modules/organizations/organizations.docs.ts";
import "../modules/organizations/admin/organizations.admin.docs.ts";
import "../modules/organizers/organizers.docs.ts";
import "../modules/organizers/roles/organizer-roles.docs.ts";
import "../modules/organizers/members/organizer-members.docs.ts";
import "../modules/seasons/organizer/seasons.organizer.docs.ts";
import "../modules/age-categories/organizer/age-category-cutoffs/age-category-cutoffs.organizer.docs.ts";
import "../modules/leagues/series/organizer/league-series.organizer.docs.ts";
import "../modules/leagues/editions/organizer/edition/league-editions.organizer.docs.ts";
import "../modules/leagues/editions/organizer/league-team/league-teams.organizer.docs.ts";
import "../modules/requests/league-registration/organizer/league-registration-requests.organizer.docs.ts";
import "../modules/competition/format/organizer/format.organizer.docs.ts";
import "../modules/competition/groups/organizer/groups.organizer.docs.ts";
import "../modules/competition/games/organizer/games.organizer.docs.ts";
import "../modules/competition/player-stats/organizer/player-stats.organizer.docs.ts";
import "../modules/competition/brackets/organizer/brackets.organizer.docs.ts";
import "../modules/shared/dropdowns/organizer/dropdowns.organizer.docs.ts";
import "../modules/requests/organizer-invite/organizer-invite-requests.docs.ts";
import "../modules/teams/teams.docs.ts";
import "../modules/teams/admin/teams.admin.docs.ts";
import "../modules/seasons/seasons.docs.ts";
import "../modules/age-categories/admin/age-categories/age-categories.admin.docs.ts";
import "../modules/age-categories/admin/age-category-cutoffs/age-category-cutoffs.admin.docs.ts";
import "../modules/leagues/editions/league-editions.docs.ts";
import "../modules/leagues/editions/admin/edition/league-editions.admin.docs.ts";
import "../modules/leagues/editions/admin/league-team/league-teams.admin.docs.ts";
import "../modules/leagues/series/league-series.docs.ts";
import "../modules/leagues/series/admin/league-series.admin.docs.ts";
import "../modules/competition/format/admin/format.admin.docs.ts";
import "../modules/competition/groups/groups.docs.ts";
import "../modules/competition/groups/admin/groups.admin.docs.ts";
import "../modules/competition/games/games.docs.ts";
import "../modules/competition/games/games.schedule.docs.ts";
import "../modules/competition/games/admin/games.admin.docs.ts";
import "../modules/competition/player-stats/player-stats.docs.ts";
import "../modules/competition/player-stats/admin/player-stats.admin.docs.ts";
import "../modules/competition/brackets/brackets.docs.ts";
import "../modules/competition/brackets/admin/brackets.admin.docs.ts";
import "../modules/notifications/notifications.docs.ts";
import "../modules/notifications/admin/notifications.admin.docs.ts";
import "../modules/notifications/organizer/notifications.organizer.docs.ts";
import "../modules/requests/membership/membership-requests.docs.ts";
import "../modules/requests/league-registration/league-registration-requests.docs.ts";
import "../modules/requests/league-registration/admin/league-registration-requests.admin.docs.ts";
import "../modules/requests/feed/incoming/incoming-feed.docs.ts";
import "../modules/requests/feed/sent/sent-feed.docs.ts";
import "../modules/directory/directory.docs.ts";
import "../modules/organizations/public/organizations.public.docs.ts";
import "../modules/teams/public/teams.public.docs.ts";
import "../modules/people/user/public/users.public.docs.ts";
import "../modules/home/home.docs.ts";
import "../modules/reports/reports.docs.ts";
import "../modules/reports/admin/reports.admin.docs.ts";
import "../modules/reports/organizer/reports.organizer.docs.ts";
import "../modules/dashboard/organizer/dashboard.organizer.docs.ts";
import "../modules/shared/dropdowns/dropdowns.docs.ts";
import "../modules/shared/dropdowns/static/roles/roles.docs.ts";
import "../modules/shared/dropdowns/static/coach-degrees/coach-degrees.docs.ts";
import "../modules/shared/dropdowns/static/referee-levels/referee-levels.docs.ts";
import "../modules/shared/dropdowns/static/player-positions/player-positions.docs.ts";
import "../modules/shared/dropdowns/static/league-statuses/league-statuses.docs.ts";
import "../modules/shared/dropdowns/static/league-formats/league-formats.docs.ts";
import "../modules/shared/dropdowns/static/group-round-types/group-round-types.docs.ts";
import "../modules/shared/dropdowns/static/game-statuses/game-statuses.docs.ts";
import "../modules/shared/dropdowns/static/game-event-types/game-event-types.docs.ts";
import "../modules/shared/dropdowns/static/organizer-types/organizer-types.docs.ts";
import "../modules/shared/dropdowns/static/organizer-entity-kinds/organizer-entity-kinds.docs.ts";
import "../modules/shared/dropdowns/dropdowns.public.docs.ts";

const generator = new OpenApiGeneratorV3(registry.definitions);

export const openApiDocument = generator.generateDocument({
  openapi: "3.0.0",
  info: {
    title: "Basketball Competition APP",
    version: "1.0.0",
    description: "Basketball competition management API",
  },
  servers: [{ url: "/api/v1" }],
  security: [{ bearerAuth: [] }],
});
