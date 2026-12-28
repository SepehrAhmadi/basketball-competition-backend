# Project Structure

```
src/
├── app.ts                  # middleware order, trust proxy, helmet, static, /docs, /health, /api/v1, errorHandler last
├── server.ts               # env validation + dotenv + zod-extend preload, listen, background jobs
├── config/                 # db, env, cors, origins, logger, rateLimit, upload limits
├── infrastructure/sms/     # ISmsProvider adapter (console, fixed for non-prod)
├── jobs/                   # JobScheduler + registered lifecycle jobs (JOBS_ENABLED toggle)
├── logger/                 # Pino logger, processHandlers (graceful shutdown), /dev/logs dashboard
├── realtime/               # Socket.IO server & rooms (live scoresheet, notifications)
├── routes/                 # index.ts (/api/v1 module routers) + health.routes.ts (/health)
├── middleware/             # see 05-middleware.md (auth/*, helmet, rateLimit, validate, errorHandler, upload/*, security.test.ts)
├── authz/                  # actor.ts, assert.ts, organizer-context.ts, platform-admin-context.ts, tenant-scope.ts (see 09-authorization.md)
├── utils/                  # see 06-utilities.md
├── shared/                 # permissions/ (legacy, organizer, platform catalogs + helpers), schemas.validation.ts, advisory.ts, transaction.ts
├── types/express/          # Request augmentation (userId, roles, adminLevel, permissions, actor, organizerContext, platformAdminContext, validated*)
├── language/message.ts     # central Persian messages
├── swagger/                # registry, helpers, zod-extend, shared docs (advisory, edition-summary), doc aggregation (243 paths)
├── prisma/schema.prisma    # Multi-tenant schema (44 migrations applied; see 04-data-model.md)
└── modules/
    ├── age-categories/
    │   ├── admin/age-categories|age-category-cutoffs/  # legacy admin (preserved until F5.8)
    │   └── organizer/age-category-cutoffs/             # /organizer/age-category-cutoffs (tenant-scoped)
    ├── competition/         # competition structure (see modules/competition.md)
    │   ├── format/          # format settings on LeagueEdition (organizer/ + admin/ + lib/)
    │   ├── groups/          # edition grouping (organizer/ + admin/ + lib/ + public read)
    │   ├── games/           # group-stage & bracket games (organizer/ + admin/ + lib/ + public read + games.schedule.*)
    │   ├── player-stats/    # live scoresheet + box scores (organizer/ + admin/ + lib/ + public read)
    │   ├── brackets/        # elimination brackets & series progression (organizer/ + admin/ + lib/ + public read)
    │   └── standings/       # computed group tables (lib/ only, no routes)
    ├── directory/           # unified public search for organizations & teams (/directory)
    ├── home/                # hybrid public + personalized home feed (/home)
    ├── leagues/             # league identity + editions (see modules/leagues.md, league-series.md)
    │   ├── series/          # LeagueSeries identity (public + organizer/ + admin/ + lib/)
    │   └── editions/        # one season of a series (public + services/ + lib/ + organizer/ + admin/)
    │       ├── services/    # league-editions, league-teams, league-roster
    │       ├── lib/         # league-edition.{access,advisories,candidates,head-coach-sync,lifecycle,locks,mapper,my-aggregate,my-scope,players,roster-writes,rules,types,visibility}
    │       ├── organizer/   # edition/ and league-team/ under /organizer/league-editions*
    │       └── admin/       # legacy edition/ and league-team/ (preserved until F5.8)
    ├── notifications/       # user & admin notifications + read state + Socket.IO push
    ├── organizations/       # org CRUD + logos + managers + admin/ + public/
    ├── organizers/          # Organizer tenant entity (/organizers, /organizer/profile) + roles/ + members/ + multi-tenant-isolation.test.ts
    ├── people/auth|user (with user/admin + user/public)|players|coaches|referees/
    ├── reports/             # public leaders/records (/reports) + legacy /admin/reports (dashboard/ & reports/ organizer/ops planned in F2.4/F5.2)
    ├── requests/            # unified consent-first requests module (see modules/requests.md)
    │   ├── membership/      # TEAM_INVITE invites, 7-day expiry, /requests/:id/*
    │   ├── league-registration/ # two-way CLUB_REQUEST / ORGANIZER_INVITE (public + organizer/ + admin/)
    │   ├── organizer-invite/# staff invites (/organizer/members/invites & /organizer-invites/:requestId/*)
    │   └── feed/            # combined UNION ALL feeds
    │       ├── incoming/    # GET /requests/incoming & /requests/summary (TEAM_INVITE + LEAGUE_INVITE + ORGANIZER_INVITE)
    │       └── sent/        # GET /requests/sent (TEAM_INVITE + CLUB_REQUEST)
    ├── seasons/             # season lifecycle (public + organizer/ + legacy admin mutations in root until F5.8)
    ├── shared/dropdowns/    # dynamic lookups (JWT) + organizer/ (/organizer/dropdowns) + admin/ + static/ (/dropdown/[name])
    └── teams/               # team CRUD + live roster + admin/ + public/
```

- `src/` — all runtime code; `rootDir: ./src`, ESM with `.ts` import suffixes.
- `src/config/` — DB adapter, Zod env validation, CORS, Pino logger, rate limits, upload limits.
- `src/middleware/` — cross-cutting request handlers; details in `05-middleware.md`.
- `src/utils/` + `src/shared/` — plain helpers; details in `06-utilities.md` (`shared/advisory.ts` holds the `Advisory` contract).
- `src/modules/` — domain folders; details in `modules/*.md`.
- `src/swagger/` — OpenAPI registry + per-module `*.docs.ts` aggregation.
- `src/prisma/` — schema, migrations, seed (super-admins only).
- Layering rationale lives in `02-architecture.md`.
