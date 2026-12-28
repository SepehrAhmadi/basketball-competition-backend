import "dotenv/config";
import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import request from "supertest";
import app from "../../app.ts";
import prisma from "../../config/db.config.ts";
import type { AdminLevel, Role } from "../../prisma/generated/prisma/enums.ts";

function mintToken(payload: {
  userId: number;
  roles?: Role[];
  adminLevel?: AdminLevel | null;
  permissions?: string[];
}) {
  return jwt.sign(
    {
      userId: payload.userId,
      roles: payload.roles ?? [],
      adminLevel: payload.adminLevel ?? null,
      permissions: payload.permissions ?? [],
    },
    process.env.ACCESS_TOKEN_SECRET as string,
    { expiresIn: "15m" },
  );
}

interface TenantFixture {
  organizerId: number;
  seasonId: number;
  cutoffId: number;
  seriesId: number;
  koSeriesId: number;
  regSeriesId: number;
  editionId: number;
  koEditionId: number;
  regEditionId: number;
  leagueTeam1Id: number;
  leagueTeam2Id: number;
  leagueTeamMember1Id: number;
  groupId: number;
  gameId: number;
  eventId: number;
  bracketSeriesId: number;
  registrationRequestId: number;
}

describe("F2.3 Multi-Tenant Isolation & IDOR Protection (/api/v1/organizer/*)", () => {
  const runTag = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const sharedSeriesName = `لیگ-تست-ایزوله-${runTag}`;
  const createdUserIds: number[] = [];
  const createdOrganizerIds: number[] = [];
  let ageCategoryId = 0;
  let organizationId = 0;
  let team1Id = 0;
  let team2Id = 0;
  let team1PlayerMemberId = 0;
  let team2PlayerMemberId = 0;

  let tokenA = "";
  let tokenB = "";
  let tokenViewerA = "";
  let tokenClubManager = "";
  let tokenSuperAdmin = "";

  let ownerAId = 0;
  let ownerBId = 0;
  let viewerAId = 0;
  let clubManagerId = 0;

  let tenantA!: TenantFixture;
  let tenantB!: TenantFixture;

  async function createUser(label: string, phoneSuffix: string) {
    const user = await prisma.user.create({
      data: {
        fullName: `MT Test ${label} ${runTag}`,
        phone: `099${phoneSuffix.padStart(8, "0").slice(-8)}`,
        email: `mt-${label}-${runTag}@test.local`,
        passwordHash: "hashed-not-used-for-jwt",
        status: "ACTIVE",
        phoneVerifiedAt: new Date(),
      },
      select: { id: true },
    });
    createdUserIds.push(user.id);
    return user.id;
  }

  async function setupTenant(
    token: string,
    slugSuffix: string,
  ): Promise<TenantFixture> {
    const orgRes = await request(app)
      .post("/api/v1/organizers")
      .set("Authorization", `Bearer ${token}`)
      .send({
        name: `برگزارکننده تست ${slugSuffix} ${runTag}`,
        slug: `mt-${slugSuffix}-${runTag}`.toLowerCase(),
        organizerType: "REGIONAL_BOARD",
        entityKind: "LEGAL_ENTITY",
      });
    assert.equal(orgRes.status, 201, JSON.stringify(orgRes.body));
    const organizerId = orgRes.body.data.id as number;
    createdOrganizerIds.push(organizerId);

    const api = (method: "get" | "post" | "put" | "patch" | "delete", path: string) =>
      request(app)[method](`/api/v1/organizer${path}`)
        .set("Authorization", `Bearer ${token}`)
        .set("X-Organizer-Id", String(organizerId));

    // Season
    const seasonRes = await api("post", "/seasons").send({
      name: `فصل تست ${slugSuffix} ${runTag}`,
      startDate: "1405/06/01",
      endDate: "1407/06/01",
      isActive: true,
    });
    assert.equal(seasonRes.status, 201, JSON.stringify(seasonRes.body));
    const seasonId = seasonRes.body.data.id as number;

    // Age Category Cutoff (null minBirthDate = open/unrestricted)
    const cutoffRes = await api("post", "/age-category-cutoffs").send({
      ageCategoryId,
      seasonId,
      minBirthDate: null,
    });
    assert.equal(cutoffRes.status, 201, JSON.stringify(cutoffRes.body));
    const cutoffId = cutoffRes.body.data.id as number;

    // Primary LeagueSeries (SAME name across Tenant A and Tenant B!)
    const seriesRes = await api("post", "/league-series").field("name", sharedSeriesName).field("ageCategoryId", String(ageCategoryId));
    assert.equal(seriesRes.status, 201, JSON.stringify(seriesRes.body));
    const seriesId = seriesRes.body.data.id as number;

    // Knockout series
    const koSeriesRes = await api("post", "/league-series")
      .field("name", `حذفی-${runTag}`)
      .field("ageCategoryId", String(ageCategoryId));
    assert.equal(koSeriesRes.status, 201, JSON.stringify(koSeriesRes.body));
    const koSeriesId = koSeriesRes.body.data.id as number;

    // Registration request series
    const regSeriesRes = await api("post", "/league-series")
      .field("name", `ثبت‌نام-${runTag}`)
      .field("ageCategoryId", String(ageCategoryId));
    assert.equal(regSeriesRes.status, 201, JSON.stringify(regSeriesRes.body));
    const regSeriesId = regSeriesRes.body.data.id as number;

    // Primary edition (GROUPS_KNOCKOUT)
    const editionRes = await api("post", "/league-editions").send({
      seriesId,
      seasonId,
      startDate: "1405/06/10",
      endDate: "1407/05/01",
      rosterDeadline: "1407/01/01",
      maxTeams: 8,
      registrationMode: "OPEN",
      minPlayersPerTeam: 1,
      maxPlayersPerTeam: 12,
    });
    assert.equal(editionRes.status, 201, JSON.stringify(editionRes.body));
    const editionId = editionRes.body.data.id as number;

    // Club registers team1 and team2 into primary edition via public route
    const r1 = await request(app)
      .post(`/api/v1/league-editions/${editionId}/teams`)
      .set("Authorization", `Bearer ${tokenClubManager}`)
      .send({ teamId: team1Id });
    assert.equal(r1.status, 201, JSON.stringify(r1.body));
    const leagueTeam1Id = r1.body.data.id as number;

    const r2 = await request(app)
      .post(`/api/v1/league-editions/${editionId}/teams`)
      .set("Authorization", `Bearer ${tokenClubManager}`)
      .send({ teamId: team2Id });
    assert.equal(r2.status, 201, JSON.stringify(r2.body));
    const leagueTeam2Id = r2.body.data.id as number;

    // Add 1 player to each team's edition roster
    const m1 = await api("post", `/league-editions/${editionId}/teams/${leagueTeam1Id}/members`).send({
      teamMemberIds: [team1PlayerMemberId],
    });
    assert.equal(m1.status, 201, JSON.stringify(m1.body));
    const leagueTeamMember1Id = m1.body.data[0].id as number;

    const m2 = await api("post", `/league-editions/${editionId}/teams/${leagueTeam2Id}/members`).send({
      teamMemberIds: [team2PlayerMemberId],
    });
    assert.equal(m2.status, 201, JSON.stringify(m2.body));

    // Set format -> GROUPS_KNOCKOUT, activate edition, create group, assign teams
    const fmtRes = await api("put", `/league-editions/${editionId}/format`).send({
      format: "GROUPS_KNOCKOUT",
      groupRoundType: "ONE_ROUND",
      defaultQualifiersPerGroup: 2,
      winPoints: 2,
      lossPoints: 1,
    });
    assert.equal(fmtRes.status, 200, JSON.stringify(fmtRes.body));

    const actRes = await api("patch", `/league-editions/${editionId}/status`).send({
      status: "ACTIVE",
    });
    assert.equal(actRes.status, 200, JSON.stringify(actRes.body));

    const groupRes = await api("post", `/league-editions/${editionId}/groups`).send({
      name: "گروه الف",
    });
    assert.equal(groupRes.status, 201, JSON.stringify(groupRes.body));
    const groupId = groupRes.body.data.id as number;

    assert.equal(
      (await api("put", `/league-editions/${editionId}/groups/${groupId}/teams/${leagueTeam1Id}`)).status,
      200,
    );
    assert.equal(
      (await api("put", `/league-editions/${editionId}/groups/${groupId}/teams/${leagueTeam2Id}`)).status,
      200,
    );

    // Create game, start LIVE, record 1 scoresheet event
    const gameRes = await api("post", `/league-editions/${editionId}/games`).send({
      homeLeagueTeamId: leagueTeam1Id,
      awayLeagueTeamId: leagueTeam2Id,
      scheduledDate: "1405/10/10",
      scheduledTime: "18:00",
    });
    assert.equal(gameRes.status, 201, JSON.stringify(gameRes.body));
    const gameId = gameRes.body.data.id as number;

    assert.equal(
      (
        await api("patch", `/league-editions/${editionId}/games/${gameId}/status`).send({
          status: "LIVE",
        })
      ).status,
      200,
    );

    const eventRes = await api(
      "post",
      `/league-editions/${editionId}/games/${gameId}/scoresheet/events`,
    ).send({
      leagueTeamMemberId: leagueTeamMember1Id,
      eventType: "TWO_PT_MADE",
    });
    assert.equal(eventRes.status, 201, JSON.stringify(eventRes.body));
    const eventId = eventRes.body.data.recentEvents[0].id as number;

    // Knockout-only edition + DRAFT bracket
    const koEditionRes = await api("post", "/league-editions").send({
      seriesId: koSeriesId,
      seasonId,
      rosterDeadline: "1407/01/01",
      maxTeams: 4,
      registrationMode: "OPEN",
      minPlayersPerTeam: 1,
    });
    assert.equal(koEditionRes.status, 201, JSON.stringify(koEditionRes.body));
    const koEditionId = koEditionRes.body.data.id as number;

    const koR1 = await request(app)
      .post(`/api/v1/league-editions/${koEditionId}/teams`)
      .set("Authorization", `Bearer ${tokenClubManager}`)
      .send({ teamId: team1Id });
    const koR2 = await request(app)
      .post(`/api/v1/league-editions/${koEditionId}/teams`)
      .set("Authorization", `Bearer ${tokenClubManager}`)
      .send({ teamId: team2Id });
    assert.equal(koR1.status, 201);
    assert.equal(koR2.status, 201);
    const koLt1 = koR1.body.data.id as number;
    const koLt2 = koR2.body.data.id as number;

    assert.equal(
      (await api("post", `/league-editions/${koEditionId}/teams/${koLt1}/members`).send({ teamMemberIds: [team1PlayerMemberId] })).status,
      201,
    );
    assert.equal(
      (await api("post", `/league-editions/${koEditionId}/teams/${koLt2}/members`).send({ teamMemberIds: [team2PlayerMemberId] })).status,
      201,
    );
    assert.equal(
      (
        await api("put", `/league-editions/${koEditionId}/format`).send({
          format: "KNOCKOUT_ONLY",
          winPoints: 2,
          lossPoints: 1,
        })
      ).status,
      200,
    );
    assert.equal(
      (await api("patch", `/league-editions/${koEditionId}/status`).send({ status: "ACTIVE" })).status,
      200,
    );
    const bracketRes = await api("post", `/league-editions/${koEditionId}/bracket`).send({
      defaultBestOf: 1,
      seeds: [koLt1, koLt2],
    });
    assert.equal(bracketRes.status, 201, JSON.stringify(bracketRes.body));
    const bracketSeriesId = bracketRes.body.data.bracket.rounds[0].series[0].id as number;

    // Registration edition (APPROVAL_REQUIRED) + pending CLUB_REQUEST
    const regEditionRes = await api("post", "/league-editions").send({
      seriesId: regSeriesId,
      seasonId,
      rosterDeadline: "1407/01/01",
      maxTeams: 8,
      registrationMode: "APPROVAL_REQUIRED",
      minPlayersPerTeam: 1,
    });
    assert.equal(regEditionRes.status, 201, JSON.stringify(regEditionRes.body));
    const regEditionId = regEditionRes.body.data.id as number;

    const clubReqRes = await request(app)
      .post(`/api/v1/league-editions/${regEditionId}/registration-requests`)
      .set("Authorization", `Bearer ${tokenClubManager}`)
      .send({ teamId: team1Id, note: "درخواست تست" });
    assert.equal(clubReqRes.status, 201, JSON.stringify(clubReqRes.body));
    const registrationRequestId = clubReqRes.body.data.id as number;

    return {
      organizerId,
      seasonId,
      cutoffId,
      seriesId,
      koSeriesId,
      regSeriesId,
      editionId,
      koEditionId,
      regEditionId,
      leagueTeam1Id,
      leagueTeam2Id,
      leagueTeamMember1Id,
      groupId,
      gameId,
      eventId,
      bracketSeriesId,
      registrationRequestId,
    };
  }

  before(async () => {
    const suffixBase = Number(runTag.slice(-6));
    ownerAId = await createUser("ownerA", String(suffixBase + 1));
    ownerBId = await createUser("ownerB", String(suffixBase + 2));
    viewerAId = await createUser("viewerA", String(suffixBase + 3));
    clubManagerId = await createUser("clubMgr", String(suffixBase + 4));
    const p1Id = await createUser("player1", String(suffixBase + 5));
    const p2Id = await createUser("player2", String(suffixBase + 6));

    tokenA = mintToken({ userId: ownerAId });
    tokenB = mintToken({ userId: ownerBId });
    tokenViewerA = mintToken({ userId: viewerAId });
    tokenClubManager = mintToken({ userId: clubManagerId });

    const superAdminUser = await prisma.user.findUnique({
      where: { phone: "09120000000" },
      select: { id: true },
    });
    assert.ok(superAdminUser, "Expected seeded SUPER_ADMIN 09120000000");
    tokenSuperAdmin = mintToken({
      userId: superAdminUser.id,
      adminLevel: "SUPER_ADMIN",
    });

    const cat = await prisma.ageCategory.create({
      data: { name: `رده-تست-MT-${runTag}` },
      select: { id: true },
    });
    ageCategoryId = cat.id;

    const org = await prisma.organization.create({
      data: { name: `باشگاه-تست-MT-${runTag}`, status: "ACTIVE" },
      select: { id: true },
    });
    organizationId = org.id;

    await prisma.organizationManager.create({
      data: { organizationId, userId: clubManagerId },
    });

    const t1 = await prisma.team.create({
      data: { organizationId, ageCategoryId, name: `تیم-یک-${runTag}`, status: "ACTIVE" },
      select: { id: true },
    });
    const t2 = await prisma.team.create({
      data: { organizationId, ageCategoryId, name: `تیم-دو-${runTag}`, status: "ACTIVE" },
      select: { id: true },
    });
    team1Id = t1.id;
    team2Id = t2.id;

    const tm1 = await prisma.teamMember.create({
      data: {
        teamId: team1Id,
        userId: p1Id,
        organizationId,
        role: "PLAYER",
        jerseyNumber: 7,
        status: "ACTIVE",
      },
      select: { id: true },
    });
    const tm2 = await prisma.teamMember.create({
      data: {
        teamId: team2Id,
        userId: p2Id,
        organizationId,
        role: "PLAYER",
        jerseyNumber: 11,
        status: "ACTIVE",
      },
      select: { id: true },
    });
    team1PlayerMemberId = tm1.id;
    team2PlayerMemberId = tm2.id;

    tenantA = await setupTenant(tokenA, "a");
    tenantB = await setupTenant(tokenB, "b");

    // Assign Viewer ("ناظر") role to viewerA on Tenant A
    const viewerRole = await prisma.organizerRole.findUnique({
      where: { organizerId_name: { organizerId: tenantA.organizerId, name: "ناظر" } },
      select: { id: true },
    });
    assert.ok(viewerRole);
    const viewerMember = await prisma.organizerMember.create({
      data: {
        organizerId: tenantA.organizerId,
        userId: viewerAId,
        isOwner: false,
        status: "ACTIVE",
      },
      select: { id: true },
    });
    await prisma.organizerMemberRole.create({
      data: {
        organizerMemberId: viewerMember.id,
        organizerRoleId: viewerRole.id,
      },
    });
  });

  after(async () => {
    try {
      if (createdOrganizerIds.length > 0) {
        const editions = await prisma.leagueEdition.findMany({
          where: { organizerId: { in: createdOrganizerIds } },
          select: { id: true },
        });
        const editionIds = editions.map((e) => e.id);
        if (editionIds.length > 0) {
          await prisma.gameEvent.deleteMany({
            where: { game: { leagueEditionId: { in: editionIds } } },
          });
          await prisma.playerGameStat.deleteMany({
            where: { game: { leagueEditionId: { in: editionIds } } },
          });
          await prisma.game.updateMany({
            where: { leagueEditionId: { in: editionIds }, rescheduledFromGameId: { not: null } },
            data: { rescheduledFromGameId: null },
          });
          await prisma.game.deleteMany({
            where: { leagueEditionId: { in: editionIds } },
          });
          await prisma.bracketSeries.updateMany({
            where: { bracket: { leagueEditionId: { in: editionIds } }, nextSeriesId: { not: null } },
            data: { nextSeriesId: null },
          });
          await prisma.bracketSeries.deleteMany({
            where: { bracket: { leagueEditionId: { in: editionIds } } },
          });
          await prisma.bracketRound.deleteMany({
            where: { bracket: { leagueEditionId: { in: editionIds } } },
          });
          await prisma.bracket.deleteMany({
            where: { leagueEditionId: { in: editionIds } },
          });
          await prisma.groupTeam.deleteMany({
            where: { group: { leagueEditionId: { in: editionIds } } },
          });
          await prisma.group.deleteMany({
            where: { leagueEditionId: { in: editionIds } },
          });
          await prisma.leagueRegistrationRequest.deleteMany({
            where: { leagueEditionId: { in: editionIds } },
          });
          await prisma.leagueTeamMember.deleteMany({
            where: { leagueTeam: { leagueEditionId: { in: editionIds } } },
          });
          await prisma.leagueTeam.deleteMany({
            where: { leagueEditionId: { in: editionIds } },
          });
          await prisma.leagueEdition.deleteMany({
            where: { id: { in: editionIds } },
          });
        }
        await prisma.leagueSeries.deleteMany({
          where: { organizerId: { in: createdOrganizerIds } },
        });
        await prisma.ageCategoryCutoff.deleteMany({
          where: { season: { organizerId: { in: createdOrganizerIds } } },
        });
        await prisma.season.deleteMany({
          where: { organizerId: { in: createdOrganizerIds } },
        });
        await prisma.organizer.deleteMany({
          where: { id: { in: createdOrganizerIds } },
        });
      }
      if (organizationId) {
        await prisma.teamMember.deleteMany({ where: { organizationId } });
        await prisma.team.deleteMany({ where: { organizationId } });
        await prisma.organizationManager.deleteMany({ where: { organizationId } });
        await prisma.organization.deleteMany({ where: { id: organizationId } });
      }
      if (ageCategoryId) {
        await prisma.ageCategory.deleteMany({ where: { id: ageCategoryId } });
      }
      if (createdUserIds.length > 0) {
        await prisma.notification.deleteMany({
          where: {
            OR: [
              { recipientUserId: { in: createdUserIds } },
              { actorUserId: { in: createdUserIds } },
            ],
          },
        });
        await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
      }
    } finally {
      await prisma.$disconnect();
    }
  });

  const asB = (method: "get" | "post" | "put" | "patch" | "delete", path: string) =>
    request(app)[method](`/api/v1/organizer${path}`)
      .set("Authorization", `Bearer ${tokenB}`)
      .set("X-Organizer-Id", String(tenantB.organizerId));

  test("allows identical LeagueSeries names across tenants and rejects duplicate within same tenant", async () => {
    const dupA = await request(app)
      .post("/api/v1/organizer/league-series")
      .set("Authorization", `Bearer ${tokenA}`)
      .set("X-Organizer-Id", String(tenantA.organizerId))
      .field("name", sharedSeriesName)
      .field("ageCategoryId", String(ageCategoryId));
    assert.equal(dupA.status, 409);
  });

  test("blocks X-Organizer-Id header spoofing with 403", async () => {
    const spoofed = await request(app)
      .get("/api/v1/organizer/seasons")
      .set("Authorization", `Bearer ${tokenB}`)
      .set("X-Organizer-Id", String(tenantA.organizerId));
    assert.equal(spoofed.status, 403);
  });

  test("isolates seasons between tenants (404 on IDOR, omitted from list)", async () => {
    const listB = await asB("get", "/seasons");
    assert.equal(listB.status, 200);
    const ids = (listB.body.data.items as { id: number }[]).map((s) => s.id);
    assert.ok(ids.includes(tenantB.seasonId));
    assert.equal(ids.includes(tenantA.seasonId), false);

    assert.equal((await asB("get", `/seasons/${tenantA.seasonId}`)).status, 404);
    assert.equal(
      (await asB("put", `/seasons/${tenantA.seasonId}`).send({ name: "hacked" })).status,
      404,
    );
    assert.equal((await asB("delete", `/seasons/${tenantA.seasonId}`)).status, 404);
  });

  test("isolates age-category-cutoffs and blocks cross-tenant seasonId binding", async () => {
    const listB = await asB("get", "/age-category-cutoffs");
    assert.equal(listB.status, 200);
    const ids = (listB.body.data.items as { id: number }[]).map((c) => c.id);
    assert.ok(ids.includes(tenantB.cutoffId));
    assert.equal(ids.includes(tenantA.cutoffId), false);

    assert.equal((await asB("get", `/age-category-cutoffs/${tenantA.cutoffId}`)).status, 404);
    assert.equal(
      (
        await asB("put", `/age-category-cutoffs/${tenantA.cutoffId}`).send({
          minBirthDate: "1385/01/01",
        })
      ).status,
      404,
    );
    assert.equal(
      (await asB("delete", `/age-category-cutoffs/${tenantA.cutoffId}`)).status,
      404,
    );
    assert.equal(
      (
        await asB("post", "/age-category-cutoffs").send({
          ageCategoryId,
          seasonId: tenantA.seasonId,
          minBirthDate: null,
        })
      ).status,
      404,
    );
    // In-use cutoff returns 409 before checking target season; unused cutoff MUST return 404 for cross-tenant seasonId.
    assert.equal(
      (
        await asB("put", `/age-category-cutoffs/${tenantB.cutoffId}`).send({
          seasonId: tenantA.seasonId,
        })
      ).status,
      409,
    );

    const unusedSeasonB = await asB("post", "/seasons").send({
      name: `فصل آزاد ب ${runTag}`,
      startDate: "1406/01/01",
      endDate: "1407/01/01",
      isActive: true,
    });
    assert.equal(unusedSeasonB.status, 201);
    const unusedCutoffB = await asB("post", "/age-category-cutoffs").send({
      ageCategoryId,
      seasonId: unusedSeasonB.body.data.id,
      minBirthDate: null,
    });
    assert.equal(unusedCutoffB.status, 201);
    assert.equal(
      (
        await asB("put", `/age-category-cutoffs/${unusedCutoffB.body.data.id}`).send({
          seasonId: tenantA.seasonId,
        })
      ).status,
      404,
    );
  });

  test("isolates league-series between tenants", async () => {
    const listB = await asB("get", "/league-series");
    assert.equal(listB.status, 200);
    const ids = (listB.body.data.items as { id: number }[]).map((s) => s.id);
    assert.ok(ids.includes(tenantB.seriesId));
    assert.equal(ids.includes(tenantA.seriesId), false);

    assert.equal((await asB("get", `/league-series/${tenantA.seriesId}`)).status, 404);
    assert.equal(
      (
        await asB("put", `/league-series/${tenantA.seriesId}`).field(
          "name",
          "hacked-series",
        )
      ).status,
      404,
    );
    assert.equal(
      (
        await asB("patch", `/league-series/${tenantA.seriesId}/status`).send({
          status: "INACTIVE",
        })
      ).status,
      404,
    );
    assert.equal((await asB("delete", `/league-series/${tenantA.seriesId}`)).status, 404);
  });

  test("isolates league-editions and blocks cross-tenant series/season combinations", async () => {
    assert.equal((await asB("get", `/league-editions/${tenantA.editionId}`)).status, 404);
    assert.equal(
      (
        await asB("put", `/league-editions/${tenantA.editionId}`).send({
          description: "hacked",
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await asB("patch", `/league-editions/${tenantA.editionId}/status`).send({
          status: "FINISHED",
        })
      ).status,
      404,
    );
    assert.equal((await asB("delete", `/league-editions/${tenantA.editionId}`)).status, 404);

    // Mixed (seriesA, seasonB) and (seriesB, seasonA) MUST fail with 404
    assert.equal(
      (
        await asB("post", "/league-editions").send({
          seriesId: tenantA.seriesId,
          seasonId: tenantB.seasonId,
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await asB("post", "/league-editions").send({
          seriesId: tenantB.seriesId,
          seasonId: tenantA.seasonId,
        })
      ).status,
      404,
    );
  });

  test("isolates league teams and roster endpoints across tenants", async () => {
    assert.equal((await asB("get", `/league-editions/${tenantA.editionId}/teams`)).status, 404);
    assert.equal(
      (await asB("get", `/league-editions/${tenantA.editionId}/eligible-teams`)).status,
      404,
    );
    assert.equal(
      (
        await asB(
          "delete",
          `/league-editions/${tenantA.editionId}/teams/${tenantA.leagueTeam1Id}`,
        )
      ).status,
      404,
    );
    assert.equal(
      (
        await asB(
          "get",
          `/league-editions/${tenantA.editionId}/teams/${tenantA.leagueTeam1Id}/members`,
        )
      ).status,
      404,
    );
    assert.equal(
      (
        await asB(
          "get",
          `/league-editions/${tenantA.editionId}/teams/${tenantA.leagueTeam1Id}/members/candidates`,
        )
      ).status,
      404,
    );
    assert.equal(
      (
        await asB(
          "post",
          `/league-editions/${tenantA.editionId}/teams/${tenantA.leagueTeam1Id}/members`,
        ).send({ teamMemberIds: [team1PlayerMemberId] })
      ).status,
      404,
    );
    assert.equal(
      (
        await asB(
          "delete",
          `/league-editions/${tenantA.editionId}/teams/${tenantA.leagueTeam1Id}/members/${tenantA.leagueTeamMember1Id}`,
        )
      ).status,
      404,
    );
  });

  test("isolates registration requests and summary across tenants", async () => {
    const listB = await asB("get", "/registration-requests");
    assert.equal(listB.status, 200);
    const ids = (listB.body.data.items as { id: number }[]).map((r) => r.id);
    assert.ok(ids.includes(tenantB.registrationRequestId));
    assert.equal(ids.includes(tenantA.registrationRequestId), false);

    const filterByA = await asB(
      "get",
      `/registration-requests?editionId=${tenantA.regEditionId}`,
    );
    assert.equal(filterByA.status, 200);
    assert.equal(filterByA.body.data.items.length, 0);

    const summaryB = await asB("get", "/registration-requests/summary");
    assert.equal(summaryB.status, 200);
    assert.equal(summaryB.body.data.pendingCount, 1);

    assert.equal(
      (await asB("post", `/registration-requests/${tenantA.registrationRequestId}/approve`)).status,
      404,
    );
    assert.equal(
      (
        await asB("post", `/registration-requests/${tenantA.registrationRequestId}/reject`).send({
          responseNote: "hacked",
        })
      ).status,
      404,
    );
    assert.equal(
      (await asB("post", `/registration-requests/${tenantA.registrationRequestId}/cancel`)).status,
      404,
    );
  });

  test("isolates competition format, groups, games, scoresheet, bracket, and blocks cross-edition injection", async () => {
    // Direct access to Tenant A's edition
    assert.equal((await asB("get", `/league-editions/${tenantA.editionId}/format`)).status, 404);
    assert.equal((await asB("get", `/league-editions/${tenantA.editionId}/groups`)).status, 404);
    assert.equal((await asB("get", `/league-editions/${tenantA.editionId}/games`)).status, 404);
    assert.equal(
      (await asB("get", `/league-editions/${tenantA.editionId}/games/${tenantA.gameId}`)).status,
      404,
    );
    assert.equal(
      (
        await asB(
          "get",
          `/league-editions/${tenantA.editionId}/games/${tenantA.gameId}/scoresheet`,
        )
      ).status,
      404,
    );
    assert.equal(
      (await asB("get", `/league-editions/${tenantA.koEditionId}/bracket`)).status,
      404,
    );

    // Cross-edition injection into Tenant B's own edition using Tenant A's child IDs
    assert.equal(
      (
        await asB("post", `/league-editions/${tenantB.editionId}/games`).send({
          homeLeagueTeamId: tenantA.leagueTeam1Id,
          awayLeagueTeamId: tenantB.leagueTeam2Id,
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await asB(
          "put",
          `/league-editions/${tenantB.editionId}/groups/${tenantA.groupId}/teams/${tenantB.leagueTeam1Id}`,
        )
      ).status,
      404,
    );
    assert.equal(
      (
        await asB(
          "delete",
          `/league-editions/${tenantB.editionId}/games/${tenantB.gameId}/scoresheet/events/${tenantA.eventId}`,
        )
      ).status,
      404,
    );
    assert.equal(
      (
        await asB("post", `/league-editions/${tenantB.koEditionId}/bracket/swap`).send({
          first: { seriesId: tenantA.bracketSeriesId, slot: "A" },
          second: { seriesId: tenantB.bracketSeriesId, slot: "B" },
        })
      ).status,
      404,
    );
  });

  test("isolates organizer dropdowns across tenants", async () => {
    const seasonsDrop = await asB("get", "/dropdowns/seasons?pageSize=100");
    assert.equal(seasonsDrop.status, 200);
    assert.equal(
      (seasonsDrop.body.data.items as { value: number }[]).some(
        (i) => i.value === tenantA.seasonId,
      ),
      false,
    );

    const seriesDrop = await asB("get", "/dropdowns/league-series?pageSize=100");
    assert.equal(seriesDrop.status, 200);
    assert.equal(
      (seriesDrop.body.data.items as { value: number }[]).some(
        (i) => i.value === tenantA.seriesId,
      ),
      false,
    );

    const editionsDrop = await asB("get", "/dropdowns/league-editions?pageSize=100");
    assert.equal(editionsDrop.status, 200);
    assert.equal(
      (editionsDrop.body.data.items as { value: number }[]).some(
        (i) => i.value === tenantA.editionId,
      ),
      false,
    );

    assert.equal(
      (await asB("get", `/dropdowns/league-groups?leagueEditionId=${tenantA.editionId}`)).status,
      404,
    );
    assert.equal(
      (await asB("get", `/dropdowns/league-teams?leagueEditionId=${tenantA.editionId}`)).status,
      404,
    );
  });

  test("enforces read-only Viewer ('ناظر') RBAC permissions on organizer routes", async () => {
    const readRes = await request(app)
      .get("/api/v1/organizer/seasons")
      .set("Authorization", `Bearer ${tokenViewerA}`)
      .set("X-Organizer-Id", String(tenantA.organizerId));
    assert.equal(readRes.status, 200);

    const writeRes = await request(app)
      .post("/api/v1/organizer/seasons")
      .set("Authorization", `Bearer ${tokenViewerA}`)
      .set("X-Organizer-Id", String(tenantA.organizerId))
      .send({
        name: "فصل غیرمجاز",
        startDate: "1406/01/01",
        endDate: "1406/12/29",
        isActive: true,
      });
    assert.equal(writeRes.status, 403);
  });

  test("preserves legacy /api/v1/admin/* and /api/v1/seasons endpoints", async () => {
    const adminEditions = await request(app)
      .get("/api/v1/admin/league-editions")
      .set("Authorization", `Bearer ${tokenSuperAdmin}`);
    assert.equal(adminEditions.status, 200);

    const legacySeasons = await request(app)
      .get("/api/v1/seasons")
      .set("Authorization", `Bearer ${tokenSuperAdmin}`);
    assert.equal(legacySeasons.status, 200);
  });
});
