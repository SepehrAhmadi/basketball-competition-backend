# Data Model

## People & Auth

- `User` — central identity: profile, credentials, refresh token, status.
- `UserRole` — static role assignments, unique `[userId, role]`.
- `UserAdmin` — admin level (1-1 with `User`), separate from domain roles.
- `AdminPermission` — fine-grained permission strings per `UserAdmin`, unique `[userAdminId, permission]`.
- `Player` — 1-1 player profile extension of `User`.
- `Coach` — 1-1 coach profile with `CoachDegree`.
- `Referee` — 1-1 referee profile with `RefereeLevel`.

## Leagues Structure

- `Season` — standalone timebox (`startDate`/`endDate` required, `isActive`); no `organizationId`; has `members` + `ageCategoryCutoffs` relations.
- `Organization` — club with status; owns `teams` + `teamSeasonMembers`.
- `OrganizationManager` — join `Organization`–`User`, unique `[organizationId, userId]`.
- `AgeCategory` — unique `name` + `createdAt`/`updatedAt`; has `cutoffs` + `leagueSeries` relations.
- `AgeCategoryCutoff` — per-season eligibility (`ageCategoryId`, `seasonId`, `minBirthDate @db.Date`); unique `[ageCategoryId, seasonId]`, index on `seasonId`; has `leagueEditions` relation.

## Teams & Rosters

- `Team` — belongs to `Organization`; has `foundedDate @db.Date`, `logoUrl`, status; has `leagueTeams` relation.
- `TeamSeasonMember` — unified roster row for coaches and players per team-season-user; unique `[teamId, seasonId, userId, role]` + unique `[teamId, seasonId, jerseyNumber]`; `isHeadCoach` default false, `status` default `ACTIVE` (soft-delete via `DELETED` + reactivation); has `leagueMemberships` relation.
- `MembershipRequest` (`membership_requests`) — team membership invitations (`kind`: `TEAM_INVITE` | `TEAM_JOIN_REQUEST`, `status`: `PENDING` | `ACCEPTED` | `REJECTED` | `CANCELED` | `EXPIRED`), linking `Team`, `Season`, `Organization`, `requestedByUserId`, and `targetUserId` with `role`, `isHeadCoach`, `jerseyNumber`, `expiresAt` (7-day TTL), and nullable `@unique pendingKey` (`TEAM_INVITE:{teamId}:{seasonId}:{targetUserId}:{role}` while `PENDING`, `null` on terminal states) to enforce single-pending uniqueness on MySQL.
- `LeagueRegistrationRequest` (`league_registration_requests`) — team registration approval requests for editions with `registrationMode = APPROVAL_REQUIRED` (`status`: `PENDING` | `APPROVED` | `REJECTED` | `CANCELED` | `EXPIRED`), linking `LeagueEdition`, `Team`, `Organization`, `requestedByUserId`, and `reviewedByUserId`, with `note`, `responseNote`, `resultingLeagueTeamId`, and nullable `@unique pendingKey` (`"{editionId}:{teamId}"` while `PENDING`, `null` on terminal transitions).

## League Series & Editions

- `LeagueSeries` (`league_series`) — the league identity: `name` + `ageCategoryId` (age category immutable after creation; a different category is a different series); unique `[ageCategoryId, name]`; has `editions` relation. Deletable only while it has zero editions.
- `LeagueEdition` (`league_editions`) — one season of one series: `seriesId`, `ageCategoryCutoffId` (season + `minBirthDate` derived from the cutoff, no `name`), status `INACTIVE`/`REGISTRATION`/`ACTIVE`/`FINISHED` (default `INACTIVE`); dates + `rosterDeadline` as `@db.Date`; registration & roster limits `registrationMode` (`OPEN` | `APPROVAL_REQUIRED`, default `OPEN`), `maxTeams` (`Int?`, optional >= 2), `minPlayersPerTeam` (`Int?`, optional >= 1, effective 1), `maxPlayersPerTeam` (`Int?`, optional >= 1); notification dedup flags `deadlineReminder48hSentAt`, `deadlineReminder24hSentAt`, `postDeadlineAlertSentAt`; competition settings `format` (`LeagueFormat?`), `winPoints` (default 2), `lossPoints` (default 1), `groupRoundType` (`GroupRoundType?`) and `defaultQualifiersPerGroup` (Int?). Unique `[seriesId, ageCategoryCutoffId]`, index on `ageCategoryCutoffId`.
- `LeagueTeam` — registration join `LeagueEdition`–`Team` (`leagueEditionId`), unique `[leagueEditionId, teamId]`; soft-delete via `DELETED` (reactivation starts with an empty roster); includes `incompleteDeadlineAlertSentAt`; has optional `groupTeam` back-relation.
- `LeagueTeamMember` — league roster selection of `TeamSeasonMember`, unique `[leagueTeamId, teamSeasonMemberId]`, index on `teamSeasonMemberId`; soft-delete via `DELETED`.
- `Group` (`league_groups`) — group of an edition: `leagueEditionId`, unique `leagueEditionId`+`name`, `qualifiersOverride`; has `teams` relation.
- `GroupTeam` (`league_group_teams`) — placement join `Group`–`LeagueTeam`: `groupId` (index), unique `leagueTeamId` (one group per league team).
- `Game` (`games`) — group-stage game: `leagueEditionId` (index), nullable `groupId` (knockout games come from brackets in Stage 5), `homeLeagueTeamId`, `awayLeagueTeamId`, `status` (`GameStatus`: `SCHEDULED`/`LIVE`/`FINISHED`/`CANCELED`), `scheduledDate` (`@db.Date`) + `scheduledTime` (`VarChar(5)`), `homeScore`/`awayScore`, `resultType` (`GameResultType`: `NORMAL`/`FORFEIT`), `forfeitLeagueTeamId`, `resultNote`, `cancelReason`, unique `rescheduledFromGameId` (self relation). FK rules: `group`, `forfeitTeam` and `rescheduledFrom` are `onDelete: Restrict` (a game's group is permanent history); home/away team FKs are `Restrict`.

## Key decisions

- Roles are a static `Role` enum (`COACH, PLAYER, REFEREE`); organization management is the `OrganizationManager` relation, not a role; admin power comes from `AdminLevel` + `AdminPermission` strings, not a dynamic RBAC table.
- Coaches are seasonal roster members via unified `TeamSeasonMember` (`role` enum, `isHeadCoach`, `jerseyNumber`), not a separate `team_coaches` table.
- `Season` is standalone; an edition's season is derived through its cutoff (`leagueEdition.ageCategoryCutoff.season`).
- League roster is a selection of `TeamSeasonMember` rows, not a copy; jersey numbers stay on the team roster.
- Format is a setting on `LeagueEdition`, not a separate entity: `LeagueFormat` (`GROUPS_KNOCKOUT`, `SINGLE_GROUP_KNOCKOUT`, `KNOCKOUT_ONLY`) with `GroupRoundType` (`ONE_ROUND`, `DOUBLE_ROUND`). `format = null` means the structure is not configured yet; group fields are non-null only for group formats; `winPoints`/`lossPoints` are always stored. Groups are `Group` rows with per-group `qualifiersOverride`; placement is manual via `GroupTeam` (upsert assign/move, `DELETE` remove; `assignTeam` locks all affected groups once in sorted order then re-reads). Unregister hard-deletes the `GroupTeam` row, so re-registration starts unassigned and restores never leak the old group. Deleting a group unassigns its teams first; deleting an edition deletes groups first (`P2003` otherwise).
- League identity (name) lives on `LeagueSeries`; `LeagueEdition` has no `name`. `LeagueSeries` is a full submodule with its own permissions (`league-series.*`) and can be deleted only with zero editions (409 `leagueSeries.hasEditions`).
- `PlayerGameStat` (`player_game_stats`) and `GameEvent` (`game_events`) hold per-player game box scores and live scoresheet events; media is URL strings (`avatarUrl`, `photoUrl`, `logoUrl`), not a table.
- Teams in `REGISTRATION`/`ACTIVE` editions cannot be soft-deleted (409 `IN_OPEN_LEAGUE`, no admin bypass); a team with any game in any edition (including canceled) also cannot be deleted (409 `HAS_GAMES`). Responses carry the matching `BLOCKER` lock and `can.delete` is false for either reason. INACTIVE status is the management tool for teams that should leave the system.

See `src/prisma/schema.prisma` for exact fields, uniques, and relations.
