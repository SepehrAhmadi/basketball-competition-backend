# Requests (`requests/`)

Unified domain module grouping user-facing and admin-reviewed request workflows plus the combined sent-requests feed:

- **`membership/`** (`src/modules/requests/membership/`): team membership invitations (`TEAM_INVITE`)
- **`league-registration/`** (`src/modules/requests/league-registration/`): two-way league-edition team registration requests (`CLUB_REQUEST`) and organizer invitations (`ORGANIZER_INVITE`)
- **`feed/incoming/`** (`src/modules/requests/feed/incoming/`): combined `GET /api/v1/requests/incoming` (`UNION ALL`) & `GET /api/v1/requests/summary` across `TEAM_INVITE` and `ORGANIZER_INVITE`
- **`feed/sent/`** (`src/modules/requests/feed/sent/`): combined `GET /api/v1/requests/sent` (`UNION ALL`) feed across `TEAM_INVITE` and `CLUB_REQUEST`

The top-level router `src/modules/requests/requests.routes.ts` mounts `/requests/*` routes (`/requests/sent`, `/requests/incoming`, `/requests/pending-count`, `/requests/summary`, `/requests/:id/*`). League-scoped registration-request routes (`/league-editions/:editionId/registration-requests*`, `/league-registration-requests/:requestId/cancel`) and admin routes (`/admin/league-registration-requests*`) are exposed by `league-registration/`.

---

## 1. Membership Requests (`requests/membership/`)

### Entities
- `MembershipRequest` (`membership_requests`) — `kind` (`TEAM_INVITE` | `TEAM_JOIN_REQUEST`), `status` (`PENDING` | `ACCEPTED` | `REJECTED` | `CANCELED` | `EXPIRED`), `teamId`, `organizationId`, `requestedByUserId`, `targetUserId`, `role` (`COACH` | `PLAYER`), `isHeadCoach`, `jerseyNumber`, `note`, `responseNote`, `pendingKey` (`@unique`, nullable), `expiresAt` (7-day TTL), `respondedAt`, `respondedByUserId`.
- **MySQL partial-unique pattern:** `pendingKey` stores `TEAM_INVITE:{teamId}:{targetUserId}:{role}` while `PENDING` and is cleared to `null` on terminal transitions.

### Responsibilities
- Creation (`POST /api/v1/requests`), `GET /requests/pending-count`, `POST /requests/:id/accept`, `POST /requests/:id/reject`, `POST /requests/:id/cancel`. (Combined `GET /requests/incoming`, `GET /requests/sent`, and `GET /requests/summary` are served by `feed/incoming/` and `feed/sent/`.)
- Expiration lifecycle (`expireStaleMembershipRequests` in `membership/lib/membership-request.lifecycle.ts`, 5-minute interval from `src/server.ts`).
- Emits `team_request.received`, `team_request.accepted`, `team_request.rejected`, `team_request.canceled`.

---

## 2. League Registration Requests (`requests/league-registration/`)

### Purpose
Handles team registration approval workflow when `LeagueEdition.registrationMode === "APPROVAL_REQUIRED"`. Slots (`maxTeams`) are consumed **only** on admin approval (when `ACTIVE` `LeagueTeam` is created/reactivated); `PENDING` requests never reserve slots and never grant league-roster access.

### Entities
- `LeagueRegistrationRequest` (`league_registration_requests`) — `direction` (`CLUB_REQUEST` | `ORGANIZER_INVITE`), `leagueEditionId`, `teamId`, `organizationId`, `requestedByUserId`, `reviewedByUserId`, `status` (`PENDING` | `APPROVED` | `REJECTED` | `CANCELED` | `EXPIRED`), `pendingKey` (`@unique`, nullable: `"{editionId}:{teamId}"` while `PENDING`, `null` on terminal states so rejected/canceled/expired teams can re-request or be re-invited with full history preserved), `note`, `responseNote`, `resultingLeagueTeamId`, `reviewedAt`.

### Permissions
- `league-registrations.view` (`CROSS_RESOURCE_DEPENDENCIES: ["leagues.view", "league-teams.view"]`)
- `league-registrations.review` (implies `league-registrations.view` + `league-teams.create`)

### Endpoints
- **Manager / User (`league-registration.routes.ts`):**
  - `POST /api/v1/league-editions/:editionId/registration-requests`
  - `GET /api/v1/league-editions/:editionId/registration-requests/my`
  - `POST /api/v1/league-editions/:editionId/registration-requests/:requestId/cancel`
  - `POST /api/v1/league-registration-requests/:requestId/cancel`
- **Admin (`admin/league-registration.admin.routes.ts`):**
  - `GET /api/v1/admin/league-registration-requests` (filters: `status`, `editionId`, `seriesId`, `seasonId`, `organizationId`, `search`; ordered FIFO `createdAt ASC, id ASC` for `PENDING`)
  - `GET /api/v1/admin/league-registration-requests/summary` -> `{ pendingCount }`
  - `POST /api/v1/admin/league-registration-requests/:requestId/approve`
  - `POST /api/v1/admin/league-registration-requests/:requestId/reject` (body `{ responseNote? }`)

### Rules, Locks & Notifications
- **Age category flexibility:** Team age category mismatch never blocks request submission or approval; mappers attach `AGE_CATEGORY_MISMATCH` (`WARNING`), compute `activeMembersCount` and `eligiblePlayersCount`, and attach `NO_ELIGIBLE_PLAYERS` (`WARNING`) when `eligiblePlayersCount === 0`.
- **Admin no-`can` rule:** Admin request payloads carry `approveLock`, `rejectLock`, and `issues: Advisory[]` — never `can`.
- **Concurrency:** Approve runs inside `runReadCommittedTransaction` with `lockLeagueEdition` (`league_editions -> league_teams -> league_groups`), re-verifying capacity (`maxTeams`), status (`REGISTRATION`), and roster deadline (`rosterDeadline`).
- **Expiration (`expireStaleRegistrationRequests`):** Marks `PENDING` requests whose edition leaves `REGISTRATION` or passes `rosterDeadline` as `EXPIRED`, clearing `pendingKey`.
- **Notifications:** Emits `league_registration.requested` (admins), `league_registration.approved`, `league_registration.rejected` (manager + head coach), and `league_registration.canceled` (admins).

---

## 3. Combined Feeds (`requests/feed/`)

- **`GET /api/v1/requests/sent` (`feed/sent/`):**
  - Supports `type` (`ALL` | `TEAM_INVITE` | `LEAGUE_REGISTRATION`), `scope` (`ALL` | `MINE`), `status` (`PENDING` | `ACCEPTED` | `APPROVED` | `REJECTED` | `CANCELED` | `EXPIRED`), `organizationId`, `teamId`, `seasonId` (applies only to `LEAGUE_REGISTRATION`; excludes `TEAM_INVITE` via `1 = 0`), `role` (`TEAM_INVITE` filter), `fromDate`, `toDate` (Jalali `YYYY/MM/DD`), `page`, `pageSize`.
  - Executes a parameterized SQL `UNION ALL` query (`sent-feed.query.ts`) ordered by `createdAt DESC, id DESC`, then batch-hydrates `MembershipRequest` (`itemType: "TEAM_INVITE"`) and `LeagueRegistrationRequest` (`itemType: "LEAGUE_REGISTRATION"`, `CLUB_REQUEST`).
- **`GET /api/v1/requests/incoming` & `GET /api/v1/requests/summary` (`feed/incoming/`):**
  - Combines personal `TEAM_INVITE` rows and `ORGANIZER_INVITE` rows targeting organizations the user manages via parameterized SQL `UNION ALL` (`incoming-feed.query.ts`).
  - `countPending` aligns with expiration rules by filtering `team: { status: "ACTIVE" }` and `organization: { status: "ACTIVE" }`.
