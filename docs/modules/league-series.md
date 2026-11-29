# League Series

## Purpose

Owns the stable identity of a league: a name bound to an age category, independent of season. Each season of a series is a `LeagueEdition` (see `leagues.md`, Part 2).

## Entities

- `LeagueSeries` (`league_series`) — `name`, `ageCategoryId`; unique `[ageCategoryId, name]`. The age category is immutable after creation; a different category is a different series.

## Endpoints

Admin (`/admin/league-series`, `verifyJWT` + `verifyAdminLevel(ADMIN, SUPER_ADMIN)`):

- `GET /` — paginated list; filters `search` (normalized name contains) and `ageCategoryId`. Items carry `ageCategory`, `editionsCount`, `deleteLock`.
- `GET /:seriesId` — single series.
- `POST /` — `{ name, ageCategoryId }` (strict); unknown age category → 404, duplicate name within category → 409.
- `PUT /:seriesId` — `{ name }` (strict); sending `ageCategoryId` → 400.
- `DELETE /:seriesId` — allowed only with zero editions; otherwise 409.

Public (`GET /league-series/:seriesId`, optional token):

- Returns `{ id, name, ageCategory, editionsCount, latestEdition }`. Non-admins do not count `INACTIVE` editions, so `latestEdition` may be `null`. `latestEdition` is the newest edition by season start date (tie: id desc); this is the "open the latest/running edition by default" endpoint. The full history is `GET /league-editions?seriesId=`.

## Permissions

- `league-series.view`, `league-series.create`, `league-series.update`, `league-series.delete`.
- The age-category list endpoint is also readable with `league-series.view` (the series form needs the category picker).

## Delete rule

`evaluateSeriesDelete(editionsCount)` (pure) allows deletion only at zero editions and otherwise returns `HAS_EDITIONS`. The admin item's `deleteLock` advisory (`BLOCKER`, `leagueSeries.hasEditions`) is derived from that same decision.

## Relationships with other modules

- → age-categories: `ageCategoryId` FK; deleting a category with series returns 409 `hasSeries`.
- → league editions: one-to-many (`editions`); an edition's season/category derives from its cutoff.
