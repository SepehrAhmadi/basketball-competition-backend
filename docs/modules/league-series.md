# League Series

## Purpose

Owns the stable identity of a league: a name bound to an age category, independent of season. Each season of a series is a `LeagueEdition` (see `leagues.md`, Part 2).

## Entities

- `LeagueSeries` (`league_series`) — `name`, `ageCategoryId`, `logoUrl` (nullable, `/uploads/league-series/`), `status` (`ACTIVE`/`INACTIVE`, default `ACTIVE`); unique `[ageCategoryId, name]`. The age category is immutable after creation; a different category is a different series.

## Endpoints

Admin (`/admin/league-series`, `verifyJWT` + `verifyAdminLevel(ADMIN, SUPER_ADMIN)`):

- `GET /` — paginated list; filters `search` (normalized name contains) and `ageCategoryId`. Items carry `logoUrl` (absolute URL), `ageCategory`, `editionsCount`, `status`, `deleteLock`, and `statusLock`.
- `GET /:seriesId` — single series, including `logoUrl`.
- `POST /` — multipart/form-data `{ name, ageCategoryId, logo? }` (strict); unknown age category → 404, duplicate name within category → 409. If no logo is sent, `logoUrl` stays null.
- `PUT /:seriesId` — multipart/form-data `{ name, logo?, removeLogo? }` (strict); `name` is required; sending `ageCategoryId` → 400. New logo takes precedence over `removeLogo`; `removeLogo="true"` with no logo clears the logo; otherwise the existing logo is kept.
- `PATCH /:seriesId/status` — strict `{ status: "ACTIVE" | "INACTIVE" }`; deactivation returns 409 while any edition is `REGISTRATION` or `ACTIVE`. Creating editions in inactive series returns 409.
- `DELETE /:seriesId` — allowed only with zero editions; otherwise 409. The logo file is removed from disk.

Public (optional token):

- `GET /league-series` — paginated list of all visible series, including those without editions; filters `search` (Persian-normalized name contains) and `ageCategoryId`. Ordered by series name then id. Items include `latestSeason`, `latestSeasonEdition`, and `defaultEdition`; latest season is the newest active season. `pageSize` is limited to 100.
- `GET /league-series/:seriesId` — series detail with `defaultEdition`, `editionsCount`, and `seasons`, listing each active season with a visible edition or `null`.

Non-admins only see `ACTIVE` series and editions whose status is not `INACTIVE`. Admins see all. The public list item shape is `{ id, name, logoUrl, ageCategory, editionsCount, latestSeason, latestSeasonEdition, defaultEdition }`; detail also includes all active `seasons`. The full history is `GET /league-editions?seriesId=`.

Authenticated (`verifyJWT` + `attachActor`, no permission required):

- `GET /me` — paginated list of league series in which the caller has at least one qualifying edition. Each item: `series` (id, name, logoUrl, ageCategory), `myRoles` (union over the series' editions, ordered MANAGER, HEAD_COACH, COACH, PLAYER), `myEditionsCount`, `latestMyEdition` (id, status, season). Ordered by latest edition season start, newest first. `/me` is registered before `/:seriesId`.

## Permissions

- `league-series.view`, `league-series.create`, `league-series.update`, `league-series.delete`.
- `GET /league-series/me` requires authentication only, the same as `GET /league-editions/me`.
- The age-category list endpoint is also readable with `league-series.view` (the series form needs the category picker).

## Delete rule

`evaluateSeriesDelete(editionsCount)` (pure) allows deletion only at zero editions and otherwise returns `HAS_EDITIONS`. The admin item's `deleteLock` advisory (`BLOCKER`, `leagueSeries.hasEditions`) is derived from that same decision.

`evaluateSeriesStatusChange` blocks deactivation while an edition is in `REGISTRATION` or `ACTIVE`. The admin item's `statusLock` is null when already inactive or deactivation is allowed.

## Relationships with other modules

- → age-categories: `ageCategoryId` FK; deleting a category with series returns 409 `hasSeries`.
- → league editions: one-to-many (`editions`); an edition's season/category derives from its cutoff.
