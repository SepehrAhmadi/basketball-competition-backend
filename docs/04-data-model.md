# Data Model

## People & Auth

- `User` — central identity: profile, credentials, `phoneVerifiedAt`, status. Multi-device refresh tokens live in `UserSession`; SMS OTPs live in `OtpCode`.
- `UserRole` — static role assignments, unique `[userId, role]`.
- `UserAdmin` — admin level (1-1 with `User`), separate from domain roles.
- `AdminPermission` — fine-grained permission strings per `UserAdmin`, unique `[userAdminId, permission]`.
- `Player` — 1-1 player profile extension of `User`.
- `Coach` — 1-1 coach profile with `CoachDegree`.
- `Referee` — 1-1 referee profile with `RefereeLevel`.

## Multi-Tenant Organizers & Pure Multi-Role RBAC (`F2.1`–`F2.3`)

- `Organizer` (`organizers`) — tenant entity with `slug @unique`, `organizerType` (`FEDERATION | REGIONAL_BOARD | CLUB_ACADEMY | INDEPENDENT`), `entityKind` (`LEGAL_ENTITY | INDIVIDUAL`), `verificationBadge` (`NONE | VERIFIED | OFFICIAL`), `autoApproveLeagues`, and `status` (`ACTIVE | SUSPENDED`). Owns `seasons`, `leagueSeries`, `leagueEditions`, `members`, `roles`, `invites`, and `notifications`.
- `Notification` (`notifications`) — multi-tenant notification storage with `NotificationScope` (`USER | ADMIN | ORGANIZER | PLATFORM_ADMIN` — `ADMIN` retained until `F5.8`), nullable `organizerId` FK (`onDelete: Cascade`), and composite indexes `[scope, organizerId, createdAt]` and `[scope, organizerId, requiredPermission, createdAt]` (migration `20261228100000_add_organizer_notifications`).
- `OrganizerMember` (`organizer_members`) — join `Organizer`–`User` with `isOwner` and `status` (`ACTIVE | SUSPENDED`), unique `[organizerId, userId]`.
- `OrganizerRole` (`organizer_roles`), `OrganizerRolePermission` (`organizer_role_permissions`), `OrganizerMemberRole` (`organizer_member_roles`) — tenant-scoped Pure Multi-Role RBAC (4 editable starter roles seeded on creation: `مدیر لیگ`, `مسئول ثبت‌نام`, `آمارگیر زنده`, `ناظر`).
- `OrganizerMemberInvite` (`organizer_member_invites`) & `OrganizerMemberInviteRole` (`organizer_member_invite_roles`) — consent-first staff invitation workflow (7-day expiry, nullable `@unique pendingKey`, `roleNameSnapshot` preserved via `onDelete: SetNull`).
- `PlatformAdmin` (`platform_admins`), `PlatformRole` (`platform_roles`), `PlatformRolePermission` (`platform_role_permissions`), `PlatformAdminRole` (`platform_admin_roles`) — parallel 4-table RBAC for internal platform ops (non-destructive backfill from `user_admins`).
- Default legacy organizer (`slug = 'default-organizer'`, `name = 'برگزارکننده پیش‌فرض'`, owned by `09120000000`) created during `20261228080000_add_organizer_tenant_isolation` backfill for pre-SaaS seasons, series, and editions.

## Leagues Structure

- `Season` — tenant-scoped timebox (`organizerId` NOT NULL, `startDate`/`endDate` required, `isActive`); indexed on `[organizerId, startDate]` and `[organizerId, isActive]`; has `ageCategoryCutoffs` relation.
- `Organization` — club with status; owns `teams` + `teamMembers`.
- `OrganizationManager` — join `Organization`–`User`, unique `[organizationId, userId]`.
- `AgeCategory` — platform-standard global lookup (`name @unique`, read-only for organizers); has `cutoffs` + `leagueSeries` + `teams` relations.
- `AgeCategoryCutoff` — per-organizer-season eligibility (`ageCategoryId`, `seasonId`, `minBirthDate @db.Date?` — nullable for unlimited/adult categories); unique `[ageCategoryId, seasonId]`, index on `seasonId`; inherits tenant isolation via `season.organizerId`.

## Teams & Rosters

- `Team` — belongs to `Organization`; has `foundedDate @db.Date`, `logoUrl`, status; has `leagueTeams` relation.
- `TeamMember` — live (non-seasonal) unified roster row for coaches and players per team-user-role; unique `[teamId, userId, role]` + unique `[teamId, jerseyNumber]`; `isHeadCoach` default false, `status` `ACTIVE | LEFT`, `joinedAt`, `leftAt`; has `leagueMemberships` relation.
- `MembershipRequest` (`membership_requests`) — team membership invitations (`kind`: `TEAM_INVITE` | `TEAM_JOIN_REQUEST`, `status`: `PENDING` | `ACCEPTED` | `REJECTED` | `CANCELED` | `EXPIRED`), linking `Team`, `Organization`, `requestedByUserId`, and `targetUserId` with `role`, `isHeadCoach`, `jerseyNumber`, `expiresAt` (7-day TTL), and nullable `@unique pendingKey` (`TEAM_INVITE:{teamId}:{targetUserId}:{role}` while `PENDING`, `null` on terminal states) to enforce single-pending uniqueness on MySQL.
- `LeagueRegistrationRequest` (`league_registration_requests`) — two-way league team registration & invitation records (`direction`: `CLUB_REQUEST` | `ORGANIZER_INVITE`, `status`: `PENDING` | `APPROVED` | `REJECTED` | `CANCELED` | `EXPIRED`), linking `LeagueEdition`, `Team`, `Organization`, `requestedByUserId`, and `reviewedByUserId`, with `note`, `responseNote`, `resultingLeagueTeamId`, and nullable `@unique pendingKey` (`"{editionId}:{teamId}"` while `PENDING`, `null` on terminal transitions).

## League Series & Editions

- `LeagueSeries` (`league_series`) — tenant-scoped league identity: `organizerId` (NOT NULL), `name`, `ageCategoryId` (age category immutable after creation); unique `[organizerId, ageCategoryId, name]` (different organizers may reuse the same name in the same category), indexes `[ageCategoryId]` and `[organizerId, status]`. Deletable only while it has zero editions.
- `LeagueEdition` (`league_editions`) — tenant-scoped edition of a series: `organizerId` (NOT NULL, enforced equal to `series.organizerId` and `season.organizerId`), `seriesId`, `ageCategoryCutoffId` (season + `minBirthDate` derived from the cutoff, no `name`), indexes `[organizerId, status]`, `[organizerId, seriesId]`, and `[ageCategoryCutoffId]`, status `INACTIVE`/`REGISTRATION`/`ACTIVE`/`FINISHED` (default `INACTIVE`); dates + `rosterDeadline` as `@db.Date`; registration & roster limits `registrationMode` (`OPEN` | `APPROVAL_REQUIRED`, default `OPEN`), `maxTeams` (`Int?`, optional >= 2), `minPlayersPerTeam` (`Int?`, optional >= 1, effective 1), `maxPlayersPerTeam` (`Int?`, optional >= 1); post-deadline alert dedup stamp `deadlineBlockedNotifiedAt`; competition settings `format` (`LeagueFormat?`), `winPoints` (default 2), `lossPoints` (default 1), `groupRoundType` (`GroupRoundType?`) and `defaultQualifiersPerGroup` (Int?). Unique `[seriesId, ageCategoryCutoffId]`.
- `LeagueTeam` — registration join `LeagueEdition`–`Team` (`leagueEditionId`), unique `[leagueEditionId, teamId]`; soft-delete via `DELETED` (reactivation starts with an empty roster); includes `reminder48hSentAt`, `reminder24hSentAt`, and `deadlineIncompleteNotifiedAt`; has optional `groupTeam` back-relation.
- `LeagueTeamMember` — league roster snapshot row with `userId`, `role`, `jerseyNumber`, `isHeadCoach`, and optional `teamMemberId?` link to `TeamMember`; synced only while edition is `REGISTRATION` and immutable in `ACTIVE`/`FINISHED`; unique `[leagueTeamId, teamMemberId]`, soft-delete via `DELETED`.
- `Group` (`league_groups`) — group of an edition: `leagueEditionId`, unique `leagueEditionId`+`name`, `qualifiersOverride`; has `teams` relation.
- `GroupTeam` (`league_group_teams`) — placement join `Group`–`LeagueTeam`: `groupId` (index), unique `leagueTeamId` (one group per league team).
- `Game` (`games`) — group-stage game: `leagueEditionId` (index), nullable `groupId` (knockout games come from brackets in Stage 5), `homeLeagueTeamId`, `awayLeagueTeamId`, `status` (`GameStatus`: `SCHEDULED`/`LIVE`/`FINISHED`/`CANCELED`), `scheduledDate` (`@db.Date`) + `scheduledTime` (`VarChar(5)`), `homeScore`/`awayScore`, `resultType` (`GameResultType`: `NORMAL`/`FORFEIT`), `forfeitLeagueTeamId`, `resultNote`, `cancelReason`, unique `rescheduledFromGameId` (self relation). FK rules: `group`, `forfeitTeam` and `rescheduledFrom` are `onDelete: Restrict` (a game's group is permanent history); home/away team FKs are `Restrict`.

## Key decisions

- Roles are a static `Role` enum (`COACH, PLAYER, REFEREE`); organization management is the `OrganizationManager` relation, not a role; admin power comes from `AdminLevel` + `AdminPermission` strings, not a dynamic RBAC table.
- Coaches are live roster members via unified `TeamMember` (`role` enum, `isHeadCoach`, `jerseyNumber`), not a separate `team_coaches` table.
- `Season` is standalone; an edition's season is derived through its cutoff (`leagueEdition.ageCategoryCutoff.season`).
- League roster is a snapshot on `LeagueTeamMember` (storing `userId`, `role`, `jerseyNumber`, `isHeadCoach`) with an optional `teamMemberId?` reference to the live `TeamMember`; edits sync only during `REGISTRATION`.
- Format is a setting on `LeagueEdition`, not a separate entity: `LeagueFormat` (`GROUPS_KNOCKOUT`, `SINGLE_GROUP_KNOCKOUT`, `KNOCKOUT_ONLY`) with `GroupRoundType` (`ONE_ROUND`, `DOUBLE_ROUND`). `format = null` means the structure is not configured yet; group fields are non-null only for group formats; `winPoints`/`lossPoints` are always stored. Groups are `Group` rows with per-group `qualifiersOverride`; placement is manual via `GroupTeam` (upsert assign/move, `DELETE` remove; `assignTeam` locks all affected groups once in sorted order then re-reads). Unregister hard-deletes the `GroupTeam` row, so re-registration starts unassigned and restores never leak the old group. Deleting a group unassigns its teams first; deleting an edition deletes groups first (`P2003` otherwise).
- League identity (name) lives on `LeagueSeries`; `LeagueEdition` has no `name`. `LeagueSeries` is a full submodule with its own permissions (`league-series.*`) and can be deleted only with zero editions (409 `leagueSeries.hasEditions`).
- `PlayerGameStat` (`player_game_stats`) and `GameEvent` (`game_events`) hold per-player game box scores and live scoresheet events; media is URL strings (`avatarUrl`, `photoUrl`, `logoUrl`), not a table.
- Teams in `REGISTRATION`/`ACTIVE` editions cannot be soft-deleted (409 `IN_OPEN_LEAGUE`, no admin bypass); a team with any game in any edition (including canceled) also cannot be deleted (409 `HAS_GAMES`). Responses carry the matching `BLOCKER` lock and `can.delete` is false for either reason. INACTIVE status is the management tool for teams that should leave the system.

See `src/prisma/schema.prisma` for exact fields, uniques, and relations.
