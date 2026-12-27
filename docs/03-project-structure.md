# Project Structure

```
src/
├── app.ts                  # middleware order, trust proxy, helmet, static, /docs, /health, /api/v1, errorHandler last
├── server.ts               # env validation + dotenv + zod-extend preload, listen, background jobs
├── config/                 # db, env, cors, origins, logger, rateLimit, upload limits
├── jobs/                   # JobScheduler + registered lifecycle jobs (JOBS_ENABLED toggle)
├── logger/                 # Pino logger, processHandlers (graceful shutdown), /dev/logs dashboard
├── realtime/               # Socket.IO server & rooms (live scoresheet, notifications)
├── routes/                 # index.ts (/api/v1 module routers) + health.routes.ts (/health)
├── middleware/             # see 05-middleware.md (auth/*, helmet, rateLimit, validate, errorHandler, upload/*, security.test.ts)
├── authz/                  # Actor loader types + assertAllowed (see 09-authorization.md)
├── utils/                  # see 06-utilities.md
├── shared/                 # PERMISSION_CATALOG, shared Zod schemas (id/editionId/pagination/search), Advisory, transaction.ts
├── types/express/          # Request augmentation (userId, roles, adminLevel, permissions, actor, validated*)
├── language/message.ts     # central Persian messages
├── swagger/                # registry, helpers, zod-extend, shared docs (advisory, edition-summary), doc aggregation
├── prisma/schema.prisma    # 20 models, enums (see 04-data-model.md)
└── modules/
    ├── age-categories/admin/age-categories|age-category-cutoffs/  # admin-only category + cutoff CRUD
    ├── competition/         # competition structure (see modules/competition.md)
    │   ├── format/          # format settings on LeagueEdition (admin/ + lib/)
    │   ├── groups/          # edition grouping (admin/ + lib/ + public read)
    │   ├── games/           # group-stage games (admin/ + lib/ + public read + games.schedule.* under /games)
    │   ├── player-stats/    # live scoresheet + box scores (see modules/stats.md)
    │   ├── brackets/        # elimination brackets & series progression
    │   └── standings/       # computed group tables (lib/ only, no routes)
    ├── directory/           # unified public search for organizations & teams (/directory)
    ├── home/                # hybrid public + personalized home feed (/home)
    ├── leagues/             # league identity + editions (see modules/leagues.md, league-series.md)
    │   ├── series/          # LeagueSeries identity + admin CRUD (/league-series, /admin/league-series)
    │   │   ├── lib/         # league-series.rules|advisories|mapper (+ rules test)
    │   │   └── admin/       # league-series.admin.*
    │   └── editions/        # one season of a series (/league-editions, /admin/league-editions)
    │       ├── services/    # league-editions, league-teams, league-roster
    │       ├── lib/         # league-edition.{access,advisories,candidates,head-coach-sync,lifecycle,locks,mapper,my-aggregate,my-scope,players,roster-writes,rules,types,visibility} (+ rules test)
    │       └── admin/       # nested admin folders: edition/ and league-team/ (incl. league-teams.admin.service.ts)
    ├── notifications/       # user & admin notifications + read state + Socket.IO push
    ├── organizations/       # org CRUD + logos + managers + admin/ (restore, status filter) + public/ (/public/organizations)
    ├── people/auth|user (with user/admin + user/public)|players|coaches|referees/
    ├── reports/             # public leaders/records (/reports) + admin reports/audit (/admin/reports) (see modules/reports.md)
    ├── requests/            # unified requests module (see modules/requests.md)
    │   ├── membership/      # TEAM_INVITE invites, 7-day expiry, /requests/:id/*
    │   ├── league-registration/ # two-way CLUB_REQUEST / ORGANIZER_INVITE, user & /admin/league-registration-requests
    │   └── feed/            # combined UNION ALL feeds
    │       ├── incoming/    # GET /requests/incoming & /requests/summary (TEAM_INVITE + ORGANIZER_INVITE)
    │       └── sent/        # GET /requests/sent (TEAM_INVITE + CLUB_REQUEST)
    ├── seasons/             # season lifecycle
    ├── shared/dropdowns/    # dynamic lookups (JWT) + static/ public enum lookups under /dropdown/[name]
    └── teams/               # team CRUD + roster + admin/ (restore, roster manage) + public/ (/public/teams)
```

- `src/` — all runtime code; `rootDir: ./src`, ESM with `.ts` import suffixes.
- `src/config/` — DB adapter, Zod env validation, CORS, Pino logger, rate limits, upload limits.
- `src/middleware/` — cross-cutting request handlers; details in `05-middleware.md`.
- `src/utils/` + `src/shared/` — plain helpers; details in `06-utilities.md` (`shared/advisory.ts` holds the `Advisory` contract).
- `src/modules/` — domain folders; details in `modules/*.md`.
- `src/swagger/` — OpenAPI registry + per-module `*.docs.ts` aggregation.
- `src/prisma/` — schema, migrations, seed (super-admins only).
- Layering rationale lives in `02-architecture.md`.
