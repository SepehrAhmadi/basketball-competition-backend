# Membership Requests

## Purpose

Manages team membership invitations (`TEAM_INVITE`) with a 7-day expiry window, single-pending uniqueness per `(team, season, targetUser, role)`, and real-time in-app notifications. Designed with `kind` (`MembershipRequestKind`) and separate `requestedByUserId` / `targetUserId` columns so player-initiated join requests (`TEAM_JOIN_REQUEST`) can be added later without schema changes.

## Entities

- `MembershipRequest` (`membership_requests`) — `kind` (`TEAM_INVITE` | `TEAM_JOIN_REQUEST`), `status` (`PENDING` | `ACCEPTED` | `REJECTED` | `CANCELED` | `EXPIRED`), `teamId`, `seasonId`, `organizationId`, `requestedByUserId`, `targetUserId`, `role` (`COACH` | `PLAYER`), `isHeadCoach`, `jerseyNumber`, `note`, `responseNote`, `pendingKey` (`@unique`, nullable), `expiresAt`, `respondedAt`, `respondedByUserId`.
- **MySQL partial-unique pattern:** `pendingKey` stores `TEAM_INVITE:{teamId}:{seasonId}:{targetUserId}:{role}` while `PENDING` and is cleared to `null` on every terminal transition (`ACCEPTED`, `REJECTED`, `CANCELED`, `EXPIRED`), enforcing at most one active `PENDING` invite per `(team, season, targetUser, role)` without blocking re-invites after rejection/cancellation/expiry.

## Responsibilities

- **Creation (`POST /api/v1/requests`):**
  - Requires `verifyJWT` + `attachActor`.
  - Policy (`membership-requests.policy.ts`): Org Manager can invite `COACH` (including `isHeadCoach`) and `PLAYER`; Head Coach can invite `COACH` (`isHeadCoach: false`) and `PLAYER`; regular Coach can invite `PLAYER` only.
  - Pure rules (`membership-request.rules.ts`) & guards: validates active `Season` (`isSeasonEditable`), target `User` + `UserRole` (`COACH`/`PLAYER`), non-duplicate active `TeamSeasonMember`, optional `jerseyNumber` (0–99, `PLAYER` only), and sets `expiresAt = now + 7 days` (`MEMBERSHIP_REQUEST_TTL_DAYS = 7`).
  - Self-invite bypass hint: if an Org Manager invites themselves, they can still use direct add (`POST /teams/:teamId/roster` with `mode: "DIRECT"`).
- **Listing & Counts:**
  - `GET /api/v1/requests`: paginated inbox/outbox (`direction=ALL|INCOMING|OUTGOING`, `status`, `organizationId`, `teamId`, `seasonId`, `kind`) with `can { accept, reject, cancel }`, `remainingSeconds`, and `advisories` (e.g. `otherSeasonTeams` when target is already in another team in the same season).
  - `GET /api/v1/requests/pending-count`: unread/pending incoming counter for header badge.
- **Transitions:**
  - `POST /api/v1/requests/:id/accept`: target user accepts; runs inside a transaction (`upsertTeamSeasonMember` + `demoteOtherHeadCoaches` + `syncHeadCoachToRegistrationLeagues` if `isHeadCoach`). Uses `fallbackNullJerseyOnConflict: true` so if the suggested `jerseyNumber` was taken before acceptance, the member still joins with `jerseyNumber: null`.
  - `POST /api/v1/requests/:id/reject`: target user rejects (`PENDING` → `REJECTED`, clears `pendingKey`).
  - `POST /api/v1/requests/:id/cancel`: sender or Org Manager cancels (`PENDING` → `CANCELED`, clears `pendingKey`).
- **Expiration Lifecycle (`lib/membership-request.lifecycle.ts`):**
  - `expireStaleMembershipRequests` marks `PENDING` requests whose `expiresAt <= now` OR whose `season` is no longer editable as `EXPIRED` and clears `pendingKey`. Runs on a 5-minute interval from `src/server.ts` and lazily on reads/transitions.
- **Notifications (`team_request.*`):**
  - Emits `team_request.received`, `team_request.accepted`, `team_request.rejected`, and `team_request.canceled` via `notifyUserEvent` (in-app DB + Socket.IO `notification:new`), with `channels` / `deliveryContext` prepared in `notification.dispatcher.ts` for future SMS/Push adapters.

## Relationships with other modules

- → `teams`: shares `upsertTeamSeasonMember` and `demoteOtherHeadCoaches` from `teams/lib/team-roster.writes.ts`; non-admin, non-self direct adds on `POST /teams/:teamId/roster` are blocked with `403`.
- → `organizations`: manager checks via `OrganizationManager` and `managedOrgIds`.
- → `seasons`: season editability and active season resolution.
- → `leagues`: head-coach acceptance syncs into `REGISTRATION` league rosters via `syncHeadCoachToRegistrationLeagues`.
- → `shared/dropdowns`: `GET /dropdowns/users` accepts optional `teamId` to annotate `teamRelation` (`ACTIVE_MEMBER` / `PENDING_INVITE` / `NONE`) and `otherSeasonTeams`.
