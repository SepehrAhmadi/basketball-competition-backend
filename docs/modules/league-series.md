# League Series

## Purpose

Owns the stable identity of a league: a name bound to an age category, independent of season. Each season of a series is a `LeagueEdition` (see `leagues.md`, Part 2).

## Entities

- `LeagueSeries` (`league_series`) — `name`, `ageCategoryId`, `logoUrl` (nullable, `/uploads/league-series/`); unique `[ageCategoryId, name]`. The age category is immutable after creation; a different category is a different series.

## Endpoints

Admin (`/admin/league-series`, `verifyJWT` + `verifyAdminLevel(ADMIN, SUPER_ADMIN)`):

- `GET /` — paginated list; filters `search` (normalized name contains) and `ageCategoryId`. Items carry `logoUrl` (absolute URL), `ageCategory`, `editionsCount`, `deleteLock`.
- `GET /:seriesId` — single series, including `logoUrl`.
- `POST /` — multipart/form-data `{ name, ageCategoryId, logo?, removeLogo? }` (strict); unknown age category → 404, duplicate name within category → 409. If no logo is sent, `logoUrl` stays null.
- `PUT /:seriesId` — multipart/form-data `{ name?, logo?, removeLogo? }` (strict); sending `ageCategoryId` → 400. New logo takes precedence over `removeLogo`; `removeLogo="true"` with no logo clears the logo; otherwise the existing logo is kept.
- `DELETE /:seriesId` — allowed only with zero editions; otherwise 409. The logo file is removed from disk.

Public (optional token):

- `GET /league-series` — paginated list of series with at least one visible edition; filters `search` (Persian-normalized name contains), `ageCategoryId`, and `seasonId`. Ordered by series name then id. `seasonId`, when supplied, limits series qualification and `latestEdition` to that season. Non-admins do not see `INACTIVE` editions; admins do. `editionsCount` counts all visible editions for the series. `pageSize` is limited to 100.
- `GET /league-series/:seriesId` — single series details.

Both endpoints return `{ id, name, logoUrl, ageCategory, editionsCount, latestEdition }`. The public list excludes series with no visible edition. `latestEdition` is the newest visible edition by season start date (tie: id desc); without a `seasonId` filter, this is the "open the latest/running edition by default" summary. The full history is `GET /league-editions?seriesId=`.

Authenticated (`verifyJWT` + `attachActor`, no permission required):

- `GET /me` — paginated list of league series in which the caller has at least one qualifying edition. Each item: `series` (id, name, logoUrl, ageCategory), `myRoles` (union over the series' editions, ordered MANAGER, HEAD_COACH, COACH, PLAYER), `myEditionsCount`, `latestMyEdition` (id, status, season). Ordered by latest edition season start, newest first. `/me` is registered before `/:seriesId`.

## Permissions

- `league-series.view`, `league-series.create`, `league-series.update`, `league-series.delete`.
- `GET /league-series/me` requires authentication only, the same as `GET /league-editions/me`.
- The age-category list endpoint is also readable with `league-series.view` (the series form needs the category picker).

## Delete rule

`evaluateSeriesDelete(editionsCount)` (pure) allows deletion only at zero editions and otherwise returns `HAS_EDITIONS`. The admin item's `deleteLock` advisory (`BLOCKER`, `leagueSeries.hasEditions`) is derived from that same decision.

## Relationships with other modules

- → age-categories: `ageCategoryId` FK; deleting a category with series returns 409 `hasSeries`.
- → league editions: one-to-many (`editions`); an edition's season/category derives from its cutoff.
