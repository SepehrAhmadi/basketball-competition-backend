import "dotenv/config";
import http from "node:http";
import type { AddressInfo } from "node:net";
import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import request from "supertest";
import { io as createSocketClient, type Socket } from "socket.io-client";
import app from "../../app.ts";
import prisma from "../../config/db.config.ts";
import { closeSocket, initSocket } from "../../realtime/socket.server.ts";
import type {
  ClientToServerEvents,
  NotificationPayload,
  ServerToClientEvents,
} from "../../realtime/realtime.types.ts";
import type { AdminLevel, Role } from "../../prisma/generated/prisma/enums.ts";
import { advanceExpiredRegistrations } from "../leagues/editions/lib/league-edition.lifecycle.ts";
import organizerInviteRequestsService from "../requests/organizer-invite/organizer-invite-requests.service.ts";
import { jalaliToGregorian } from "../../utils/date.util.ts";

type TestSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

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

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function connectSocket(
  url: string,
  auth: { token: string; organizerId?: number },
): Promise<TestSocket> {
  return new Promise((resolve, reject) => {
    const socket: TestSocket = createSocketClient(url, {
      transports: ["websocket"],
      forceNew: true,
      reconnection: false,
      auth,
    });
    const timer = setTimeout(() => {
      socket.disconnect();
      reject(new Error("Socket connection timed out"));
    }, 5000);
    socket.once("connect", () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once("connect_error", (err) => {
      clearTimeout(timer);
      socket.disconnect();
      reject(err);
    });
  });
}

function collectNotifications(socket: TestSocket): NotificationPayload[] {
  const events: NotificationPayload[] = [];
  socket.on("notification:new", (payload) => {
    events.push(payload);
  });
  return events;
}

describe("F2.4 Multi-Tenant Realtime, Notifications, Jobs, Dashboard & Reports Isolation", () => {
  const runTag = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const provinceA = `تست-استان-الف-${runTag}`;
  const provinceB = `تست-استان-ب-${runTag}`;
  const cityA = `تست-شهر-الف-${runTag}`;
  const cityB = `تست-شهر-ب-${runTag}`;

  const createdUserIds: number[] = [];
  const createdOrganizerIds: number[] = [];
  const createdOrganizationIds: number[] = [];
  const createdTeamIds: number[] = [];
  const activeSockets: TestSocket[] = [];

  let ageCategoryId = 0;
  let server!: http.Server;
  let socketUrl = "";

  let ownerAId = 0;
  let ownerBId = 0;
  let staffAId = 0;
  let inviteeId = 0;
  let clubManagerAId = 0;
  let clubManagerBId = 0;
  let playerAId = 0;
  let playerBId = 0;
  let superAdminId = 0;

  let tokenA = "";
  let tokenB = "";
  let tokenStaffA = "";
  let tokenInvitee = "";
  let tokenClubA = "";
  let tokenClubB = "";
  let tokenSuperAdmin = "";

  let orgAId = 0;
  let orgBId = 0;
  let suspendedOrgId = 0;
  let clubAId = 0;
  let clubBId = 0;
  let teamA1Id = 0;
  let teamA2Id = 0;
  let teamB1Id = 0;
  let teamB2Id = 0;
  let teamA1MemberId = 0;
  let teamA2MemberId = 0;
  let teamB1MemberId = 0;
  let teamB2MemberId = 0;

  let seasonAId = 0;
  let seasonBId = 0;
  let cutoffAId = 0;
  let cutoffBId = 0;
  let seriesAId = 0;
  let seriesBId = 0;
  let editionAId = 0;
  let editionBId = 0;
  let editionABlockedId = 0;
  let editionAPromoteId = 0;
  let editionSuspId = 0;
  let gameAId = 0;
  let gameBId = 0;

  let staffARoleId = 0;
  let staffAMemberId = 0;
  let seasonViewerRoleId = 0;
  let seasonARefNotifId = 0;
  let staffInviteId = 0;
  let preJoinNotifId = 0;

  async function createUser(label: string, suffix: string): Promise<number> {
    const user = await prisma.user.create({
      data: {
        fullName: `F24 ${label} ${runTag}`,
        phone: `098${suffix.padStart(8, "0").slice(-8)}`,
        email: `f24-${label}-${runTag}@test.local`,
        passwordHash: "hashed-not-used",
        status: "ACTIVE",
        phoneVerifiedAt: new Date(),
        birthDate: new Date("2006-05-01T12:00:00Z"),
      },
      select: { id: true },
    });
    createdUserIds.push(user.id);
    return user.id;
  }

  function orgReq(token: string, orgId: number) {
    return {
      get: (path: string) =>
        request(app)
          .get(`/api/v1/organizer${path}`)
          .set("Authorization", `Bearer ${token}`)
          .set("X-Organizer-Id", String(orgId)),
      post: (path: string) =>
        request(app)
          .post(`/api/v1/organizer${path}`)
          .set("Authorization", `Bearer ${token}`)
          .set("X-Organizer-Id", String(orgId)),
      put: (path: string) =>
        request(app)
          .put(`/api/v1/organizer${path}`)
          .set("Authorization", `Bearer ${token}`)
          .set("X-Organizer-Id", String(orgId)),
      patch: (path: string) =>
        request(app)
          .patch(`/api/v1/organizer${path}`)
          .set("Authorization", `Bearer ${token}`)
          .set("X-Organizer-Id", String(orgId)),
      delete: (path: string) =>
        request(app)
          .delete(`/api/v1/organizer${path}`)
          .set("Authorization", `Bearer ${token}`)
          .set("X-Organizer-Id", String(orgId)),
    };
  }

  async function seedPlayedGame(params: {
    token: string;
    organizerId: number;
    editionId: number;
    team1Id: number;
    team2Id: number;
    team1MemberId: number;
    team2MemberId: number;
    gameDate: string;
    homeScore: number;
    awayScore: number;
    points1: number;
    points2: number;
  }): Promise<number> {
    const api = orgReq(params.token, params.organizerId);

    // Direct registration by club manager isn't needed if owner can invite & accept or register.
    // Update format first.
    const fmtRes = await api
      .put(`/league-editions/${params.editionId}/format`)
      .send({
        format: "SINGLE_GROUP_KNOCKOUT",
        winPoints: 2,
        lossPoints: 1,
        groupRoundType: "ONE_ROUND",
        defaultQualifiersPerGroup: 1,
      });
    assert.equal(fmtRes.status, 200, JSON.stringify(fmtRes.body));

    // Insert LeagueTeams + LeagueTeamMembers directly for crisp fixture setup
    const lt1 = await prisma.leagueTeam.create({
      data: {
        leagueEditionId: params.editionId,
        teamId: params.team1Id,
        status: "ACTIVE",
      },
    });
    const lt2 = await prisma.leagueTeam.create({
      data: {
        leagueEditionId: params.editionId,
        teamId: params.team2Id,
        status: "ACTIVE",
      },
    });
    const tm1 = await prisma.teamMember.findUniqueOrThrow({
      where: { id: params.team1MemberId },
    });
    const tm2 = await prisma.teamMember.findUniqueOrThrow({
      where: { id: params.team2MemberId },
    });
    const ltm1 = await prisma.leagueTeamMember.create({
      data: {
        leagueTeamId: lt1.id,
        teamMemberId: tm1.id,
        userId: tm1.userId,
        role: "PLAYER",
        jerseyNumber: tm1.jerseyNumber,
        isHeadCoach: false,
        status: "ACTIVE",
      },
    });
    const ltm2 = await prisma.leagueTeamMember.create({
      data: {
        leagueTeamId: lt2.id,
        teamMemberId: tm2.id,
        userId: tm2.userId,
        role: "PLAYER",
        jerseyNumber: tm2.jerseyNumber,
        isHeadCoach: false,
        status: "ACTIVE",
      },
    });

    await prisma.leagueEdition.update({
      where: { id: params.editionId },
      data: { status: "ACTIVE" },
    });

    const grpRes = await api
      .post(`/league-editions/${params.editionId}/groups`)
      .send({ name: "گروه A" });
    assert.equal(grpRes.status, 201, JSON.stringify(grpRes.body));
    const groupId = grpRes.body.data.id as number;

    const assign1 = await api.put(
      `/league-editions/${params.editionId}/groups/${groupId}/teams/${lt1.id}`,
    );
    assert.equal(assign1.status, 200, JSON.stringify(assign1.body));
    const assign2 = await api.put(
      `/league-editions/${params.editionId}/groups/${groupId}/teams/${lt2.id}`,
    );
    assert.equal(assign2.status, 200, JSON.stringify(assign2.body));

    const game = await prisma.game.create({
      data: {
        leagueEditionId: params.editionId,
        groupId,
        homeLeagueTeamId: lt1.id,
        awayLeagueTeamId: lt2.id,
        status: "FINISHED",
        resultType: "NORMAL",
        scheduledDate: jalaliToGregorian(params.gameDate),
        scheduledTime: "16:00",
        homeScore: params.homeScore,
        awayScore: params.awayScore,
      },
    });

    await prisma.playerGameStat.createMany({
      data: [
        {
          gameId: game.id,
          leagueTeamId: lt1.id,
          leagueTeamMemberId: ltm1.id,
          isStarter: true,
          fg2m: Math.floor(params.points1 / 2),
          fg2a: Math.floor(params.points1 / 2) + 2,
          ftm: params.points1 % 2,
          fta: params.points1 % 2,
          orb: 2,
          drb: 3,
          ast: 4,
          stl: 1,
          blk: 1,
          tov: 1,
          pf: 2,
          points: params.points1,
        },
        {
          gameId: game.id,
          leagueTeamId: lt2.id,
          leagueTeamMemberId: ltm2.id,
          isStarter: true,
          fg2m: Math.floor(params.points2 / 2),
          fg2a: Math.floor(params.points2 / 2) + 2,
          ftm: params.points2 % 2,
          fta: params.points2 % 2,
          orb: 1,
          drb: 2,
          ast: 2,
          stl: 0,
          blk: 0,
          tov: 2,
          pf: 3,
          points: params.points2,
        },
      ],
    });

    return game.id;
  }

  before(async () => {
    const existingCat = await prisma.ageCategory.findFirst({
      select: { id: true },
    });
    assert.ok(existingCat, "Expected at least one AgeCategory in DB");
    ageCategoryId = existingCat.id;

    server = http.createServer(app);
    initSocket(server);
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    socketUrl = `http://127.0.0.1:${addr.port}`;

    const suffixBase = Number(runTag.slice(-6));
    ownerAId = await createUser("ownerA", String(suffixBase + 1));
    ownerBId = await createUser("ownerB", String(suffixBase + 2));
    staffAId = await createUser("staffA", String(suffixBase + 3));
    inviteeId = await createUser("invitee", String(suffixBase + 4));
    clubManagerAId = await createUser("clubMgrA", String(suffixBase + 5));
    clubManagerBId = await createUser("clubMgrB", String(suffixBase + 6));
    playerAId = await createUser("playerA", String(suffixBase + 7));
    playerBId = await createUser("playerB", String(suffixBase + 8));
    superAdminId = await createUser("superAdmin", String(suffixBase + 9));

    await prisma.userAdmin.create({
      data: { userId: superAdminId, level: "SUPER_ADMIN" },
    });

    tokenA = mintToken({ userId: ownerAId });
    tokenB = mintToken({ userId: ownerBId });
    tokenStaffA = mintToken({ userId: staffAId });
    tokenInvitee = mintToken({ userId: inviteeId });
    tokenClubA = mintToken({ userId: clubManagerAId });
    tokenClubB = mintToken({ userId: clubManagerBId });
    tokenSuperAdmin = mintToken({
      userId: superAdminId,
      adminLevel: "SUPER_ADMIN",
    });

    // Clubs & teams (distinct for Tenant A vs Tenant B)
    const clubA = await prisma.organization.create({
      data: {
        name: `باشگاه الف ${runTag}`,
        status: "ACTIVE",
        city: cityA,
        managers: { create: { userId: clubManagerAId } },
      },
    });
    const clubB = await prisma.organization.create({
      data: {
        name: `باشگاه ب ${runTag}`,
        status: "ACTIVE",
        city: cityB,
        managers: { create: { userId: clubManagerBId } },
      },
    });
    clubAId = clubA.id;
    clubBId = clubB.id;
    createdOrganizationIds.push(clubAId, clubBId);

    const tA1 = await prisma.team.create({
      data: {
        organizationId: clubAId,
        ageCategoryId,
        name: `تیم الف-۱ ${runTag}`,
        status: "ACTIVE",
      },
    });
    const tA2 = await prisma.team.create({
      data: {
        organizationId: clubAId,
        ageCategoryId,
        name: `تیم الف-۲ ${runTag}`,
        status: "ACTIVE",
      },
    });
    const tB1 = await prisma.team.create({
      data: {
        organizationId: clubBId,
        ageCategoryId,
        name: `تیم ب-۱ ${runTag}`,
        status: "ACTIVE",
      },
    });
    const tB2 = await prisma.team.create({
      data: {
        organizationId: clubBId,
        ageCategoryId,
        name: `تیم ب-۲ ${runTag}`,
        status: "ACTIVE",
      },
    });
    teamA1Id = tA1.id;
    teamA2Id = tA2.id;
    teamB1Id = tB1.id;
    teamB2Id = tB2.id;
    createdTeamIds.push(teamA1Id, teamA2Id, teamB1Id, teamB2Id);

    const tmA1 = await prisma.teamMember.create({
      data: {
        teamId: teamA1Id,
        userId: playerAId,
        organizationId: clubAId,
        role: "PLAYER",
        jerseyNumber: 7,
        status: "ACTIVE",
      },
    });
    const tmA2 = await prisma.teamMember.create({
      data: {
        teamId: teamA2Id,
        userId: clubManagerAId,
        organizationId: clubAId,
        role: "PLAYER",
        jerseyNumber: 8,
        status: "ACTIVE",
      },
    });
    const tmB1 = await prisma.teamMember.create({
      data: {
        teamId: teamB1Id,
        userId: playerBId,
        organizationId: clubBId,
        role: "PLAYER",
        jerseyNumber: 11,
        status: "ACTIVE",
      },
    });
    const tmB2 = await prisma.teamMember.create({
      data: {
        teamId: teamB2Id,
        userId: clubManagerBId,
        organizationId: clubBId,
        role: "PLAYER",
        jerseyNumber: 12,
        status: "ACTIVE",
      },
    });
    teamA1MemberId = tmA1.id;
    teamA2MemberId = tmA2.id;
    teamB1MemberId = tmB1.id;
    teamB2MemberId = tmB2.id;

    // Create Organizer A, Organizer B, and a suspended Organizer
    const createOrgA = await request(app)
      .post("/api/v1/organizers")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        name: `برگزارکننده الف ${runTag}`,
        slug: `f24-org-a-${runTag}`.toLowerCase(),
        organizerType: "REGIONAL_BOARD",
        entityKind: "LEGAL_ENTITY",
        province: provinceA,
        city: cityA,
      });
    assert.equal(createOrgA.status, 201, JSON.stringify(createOrgA.body));
    orgAId = createOrgA.body.data.id as number;
    createdOrganizerIds.push(orgAId);

    const createOrgB = await request(app)
      .post("/api/v1/organizers")
      .set("Authorization", `Bearer ${tokenB}`)
      .send({
        name: `برگزارکننده ب ${runTag}`,
        slug: `f24-org-b-${runTag}`.toLowerCase(),
        organizerType: "REGIONAL_BOARD",
        entityKind: "LEGAL_ENTITY",
        province: provinceB,
        city: cityB,
      });
    assert.equal(createOrgB.status, 201, JSON.stringify(createOrgB.body));
    orgBId = createOrgB.body.data.id as number;
    createdOrganizerIds.push(orgBId);

    const createOrgSusp = await request(app)
      .post("/api/v1/organizers")
      .set("Authorization", `Bearer ${tokenB}`)
      .send({
        name: `برگزارکننده معلق ${runTag}`,
        slug: `f24-org-s-${runTag}`.toLowerCase(),
        organizerType: "INDEPENDENT",
        entityKind: "INDIVIDUAL",
        province: provinceB,
        city: cityB,
      });
    assert.equal(createOrgSusp.status, 201, JSON.stringify(createOrgSusp.body));
    suspendedOrgId = createOrgSusp.body.data.id as number;
    createdOrganizerIds.push(suspendedOrgId);

    // Pre-join notification for Organizer A (must NOT be visible to Staff A who joins later)
    const preJoinNotif = await prisma.notification.create({
      data: {
        scope: "ORGANIZER",
        organizerId: orgAId,
        requiredPermission: "games.view",
        type: "game.created",
        action: "create",
        entityType: "GAME",
        title: "اعلان قبل از عضویت همکار",
        message: "قبل از ورود همکار",
        createdAt: new Date(Date.now() - 60_000),
      },
    });
    preJoinNotifId = preJoinNotif.id;

    // Create custom roles in Org A
    const roleGamesOnly = await orgReq(tokenA, orgAId)
      .post("/roles")
      .send({
        name: `نقش بازی ${runTag}`,
        permissions: ["games.view"],
      });
    assert.equal(roleGamesOnly.status, 201, JSON.stringify(roleGamesOnly.body));
    staffARoleId = roleGamesOnly.body.data.id as number;

    const roleSeasons = await orgReq(tokenA, orgAId)
      .post("/roles")
      .send({
        name: `نقش فصل ${runTag}`,
        permissions: ["seasons.view"],
      });
    assert.equal(roleSeasons.status, 201, JSON.stringify(roleSeasons.body));
    seasonViewerRoleId = roleSeasons.body.data.id as number;

    // Invite Staff A & accept so memberCreatedAt > preJoinNotif.createdAt
    const staffUser = await prisma.user.findUniqueOrThrow({
      where: { id: staffAId },
      select: { phone: true },
    });
    const invStaffRes = await orgReq(tokenA, orgAId)
      .post("/members/invites")
      .send({ phone: staffUser.phone, roleIds: [staffARoleId] });
    assert.equal(invStaffRes.status, 201, JSON.stringify(invStaffRes.body));
    const acceptStaffRes = await request(app)
      .post(`/api/v1/organizer-invites/${invStaffRes.body.data.id}/accept`)
      .set("Authorization", `Bearer ${tokenStaffA}`);
    assert.equal(acceptStaffRes.status, 200, JSON.stringify(acceptStaffRes.body));
    staffAMemberId = acceptStaffRes.body.data.member.id as number;

    // Seed seasons, cutoffs, series, editions for A and B
    const sA = await orgReq(tokenA, orgAId).post("/seasons").send({
      name: `فصل الف ${runTag}`,
      startDate: "1405/01/01",
      endDate: "1406/12/29",
      isActive: true,
    });
    assert.equal(sA.status, 201, JSON.stringify(sA.body));
    seasonAId = sA.body.data.id as number;

    const sB = await orgReq(tokenB, orgBId).post("/seasons").send({
      name: `فصل ب ${runTag}`,
      startDate: "1405/01/01",
      endDate: "1406/12/29",
      isActive: true,
    });
    assert.equal(sB.status, 201, JSON.stringify(sB.body));
    seasonBId = sB.body.data.id as number;

    const cA = await orgReq(tokenA, orgAId).post("/age-category-cutoffs").send({
      ageCategoryId,
      seasonId: seasonAId,
      minBirthDate: null,
    });
    assert.equal(cA.status, 201, JSON.stringify(cA.body));
    cutoffAId = cA.body.data.id as number;

    const cB = await orgReq(tokenB, orgBId).post("/age-category-cutoffs").send({
      ageCategoryId,
      seasonId: seasonBId,
      minBirthDate: null,
    });
    assert.equal(cB.status, 201, JSON.stringify(cB.body));
    cutoffBId = cB.body.data.id as number;

    const serA = await orgReq(tokenA, orgAId).post("/league-series").send({
      name: `سری الف ${runTag}`,
      ageCategoryId,
    });
    assert.equal(serA.status, 201, JSON.stringify(serA.body));
    seriesAId = serA.body.data.id as number;

    const serB = await orgReq(tokenB, orgBId).post("/league-series").send({
      name: `سری ب ${runTag}`,
      ageCategoryId,
    });
    assert.equal(serB.status, 201, JSON.stringify(serB.body));
    seriesBId = serB.body.data.id as number;

    const edA = await orgReq(tokenA, orgAId).post("/league-editions").send({
      seriesId: seriesAId,
      seasonId: seasonAId,
      registrationMode: "APPROVAL_REQUIRED",
    });
    assert.equal(edA.status, 201, JSON.stringify(edA.body));
    editionAId = edA.body.data.id as number;

    const edB = await orgReq(tokenB, orgBId).post("/league-editions").send({
      seriesId: seriesBId,
      seasonId: seasonBId,
      registrationMode: "OPEN",
    });
    assert.equal(edB.status, 201, JSON.stringify(edB.body));
    editionBId = edB.body.data.id as number;

    // Seed played games in Tenant A (100-70, playerA scores 42) and Tenant B (80-60, playerB scores 55)
    gameAId = await seedPlayedGame({
      token: tokenA,
      organizerId: orgAId,
      editionId: editionAId,
      team1Id: teamA1Id,
      team2Id: teamA2Id,
      team1MemberId: teamA1MemberId,
      team2MemberId: teamA2MemberId,
      gameDate: "1405/09/15",
      homeScore: 100,
      awayScore: 70,
      points1: 42,
      points2: 20,
    });

    gameBId = await seedPlayedGame({
      token: tokenB,
      organizerId: orgBId,
      editionId: editionBId,
      team1Id: teamB1Id,
      team2Id: teamB2Id,
      team1MemberId: teamB1MemberId,
      team2MemberId: teamB2MemberId,
      gameDate: "1405/09/20",
      homeScore: 80,
      awayScore: 60,
      points1: 55,
      points2: 18,
    });

    // Edition on suspended organizer (must NOT appear in public /home or /reports/*)
    const sSusp = await orgReq(tokenB, suspendedOrgId).post("/seasons").send({
      name: `فصل معلق ${runTag}`,
      startDate: "1405/01/01",
      endDate: "1406/12/29",
      isActive: true,
    });
    const cSusp = await orgReq(tokenB, suspendedOrgId)
      .post("/age-category-cutoffs")
      .send({
        ageCategoryId,
        seasonId: sSusp.body.data.id,
        minBirthDate: null,
      });
    assert.equal(cSusp.status, 201, JSON.stringify(cSusp.body));
    const serSusp = await orgReq(tokenB, suspendedOrgId)
      .post("/league-series")
      .send({ name: `سری معلق ${runTag}`, ageCategoryId });
    const edSusp = await orgReq(tokenB, suspendedOrgId)
      .post("/league-editions")
      .send({
        seriesId: serSusp.body.data.id,
        seasonId: sSusp.body.data.id,
      });
    editionSuspId = edSusp.body.data.id as number;
    await seedPlayedGame({
      token: tokenB,
      organizerId: suspendedOrgId,
      editionId: editionSuspId,
      team1Id: teamB1Id,
      team2Id: teamB2Id,
      team1MemberId: teamB1MemberId,
      team2MemberId: teamB2MemberId,
      gameDate: "1405/09/21",
      homeScore: 99,
      awayScore: 50,
      points1: 77,
      points2: 10,
    });
    await prisma.organizer.update({
      where: { id: suspendedOrgId },
      data: { status: "SUSPENDED" },
    });

    // Additional Tenant A editions for background lifecycle job tests
    const serABlocked = await orgReq(tokenA, orgAId).post("/league-series").send({
      name: `سری بلاک ${runTag}`,
      ageCategoryId,
    });
    const serAPromote = await orgReq(tokenA, orgAId).post("/league-series").send({
      name: `سری ارتقا ${runTag}`,
      ageCategoryId,
    });
    const edBlocked = await prisma.leagueEdition.create({
      data: {
        organizerId: orgAId,
        seriesId: serABlocked.body.data.id,
        ageCategoryCutoffId: cutoffAId,
        status: "REGISTRATION",
        rosterDeadline: new Date("2025-01-01T12:00:00Z"),
      },
    });
    editionABlockedId = edBlocked.id;

    const edPromote = await prisma.leagueEdition.create({
      data: {
        organizerId: orgAId,
        seriesId: serAPromote.body.data.id,
        ageCategoryCutoffId: cutoffAId,
        status: "REGISTRATION",
        rosterDeadline: new Date("2025-01-01T12:00:00Z"),
      },
    });
    editionAPromoteId = edPromote.id;

    const pLt1 = await prisma.leagueTeam.create({
      data: { leagueEditionId: editionAPromoteId, teamId: teamA1Id, status: "ACTIVE" },
    });
    const pLt2 = await prisma.leagueTeam.create({
      data: { leagueEditionId: editionAPromoteId, teamId: teamA2Id, status: "ACTIVE" },
    });
    await prisma.leagueTeamMember.createMany({
      data: [
        {
          leagueTeamId: pLt1.id,
          teamMemberId: teamA1MemberId,
          userId: playerAId,
          role: "PLAYER",
          jerseyNumber: 7,
          status: "ACTIVE",
        },
        {
          leagueTeamId: pLt2.id,
          teamMemberId: teamA2MemberId,
          userId: clubManagerAId,
          role: "PLAYER",
          jerseyNumber: 8,
          status: "ACTIVE",
        },
      ],
    });
  });

  after(async () => {
    try {
      for (const s of activeSockets) {
        s.disconnect();
      }
      await closeSocket();
      if (server?.listening) {
        server.closeAllConnections?.();
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }

      if (createdOrganizerIds.length > 0) {
        await prisma.notification.deleteMany({
          where: { organizerId: { in: createdOrganizerIds } },
        });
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
      }

      if (createdOrganizerIds.length > 0) {
        const editions = await prisma.leagueEdition.findMany({
          where: { organizerId: { in: createdOrganizerIds } },
          select: { id: true },
        });
        const editionIds = editions.map((e) => e.id);
        if (editionIds.length > 0) {
          const games = await prisma.game.findMany({
            where: { leagueEditionId: { in: editionIds } },
            select: { id: true },
          });
          const gameIds = games.map((g) => g.id);
          if (gameIds.length > 0) {
            await prisma.playerGameStat.deleteMany({
              where: { gameId: { in: gameIds } },
            });
            await prisma.gameEvent.deleteMany({
              where: { gameId: { in: gameIds } },
            });
            await prisma.game.deleteMany({ where: { id: { in: gameIds } } });
          }
          await prisma.leagueRegistrationRequest.deleteMany({
            where: { leagueEditionId: { in: editionIds } },
          });
          await prisma.groupTeam.deleteMany({
            where: { group: { leagueEditionId: { in: editionIds } } },
          });
          await prisma.group.deleteMany({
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
        await prisma.organizerMemberInvite.deleteMany({
          where: { organizerId: { in: createdOrganizerIds } },
        });
        await prisma.organizerMember.deleteMany({
          where: { organizerId: { in: createdOrganizerIds } },
        });
        await prisma.organizerRole.deleteMany({
          where: { organizerId: { in: createdOrganizerIds } },
        });
        await prisma.organizer.deleteMany({
          where: { id: { in: createdOrganizerIds } },
        });
      }

      if (createdTeamIds.length > 0) {
        await prisma.teamMember.deleteMany({
          where: { teamId: { in: createdTeamIds } },
        });
        await prisma.team.deleteMany({ where: { id: { in: createdTeamIds } } });
      }
      if (createdOrganizationIds.length > 0) {
        await prisma.organizationManager.deleteMany({
          where: { organizationId: { in: createdOrganizationIds } },
        });
        await prisma.organization.deleteMany({
          where: { id: { in: createdOrganizationIds } },
        });
      }
      if (createdUserIds.length > 0) {
        await prisma.userAdmin.deleteMany({
          where: { userId: { in: createdUserIds } },
        });
        await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
      }
    } finally {
      await prisma.$disconnect();
    }
  });

  test("Notification tenant isolation, memberCreatedAt guard, and staff invite notifications", async () => {
    const ownerANotifs = await orgReq(tokenA, orgAId).get("/notifications");
    assert.equal(ownerANotifs.status, 200);
    const seasonNotif = ownerANotifs.body.data.items.find(
      (n: NotificationPayload) => n.type === "season.created",
    );
    assert.ok(seasonNotif, "Owner A should see season.created notification");
    assert.equal(seasonNotif.organizerId, orgAId);
    assert.equal(seasonNotif.scope, "ORGANIZER");
    seasonARefNotifId = seasonNotif.id;

    // Tenant B cannot see or mark Tenant A notification read
    const ownerBNotifs = await orgReq(tokenB, orgBId).get("/notifications");
    assert.equal(ownerBNotifs.status, 200);
    assert.equal(
      ownerBNotifs.body.data.items.some(
        (n: NotificationPayload) => n.id === seasonARefNotifId,
      ),
      false,
    );
    const crossRead = await orgReq(tokenB, orgBId).patch(
      `/notifications/${seasonARefNotifId}/read`,
    );
    assert.equal(crossRead.status, 404);

    // Staff A (games.view only) sees neither seasons.view nor pre-join games.view notifications
    const staffANotifs = await orgReq(tokenStaffA, orgAId).get("/notifications");
    assert.equal(staffANotifs.status, 200);
    assert.equal(
      staffANotifs.body.data.items.some(
        (n: NotificationPayload) => n.id === seasonARefNotifId,
      ),
      false,
    );
    assert.equal(
      staffANotifs.body.data.items.some(
        (n: NotificationPayload) => n.id === preJoinNotifId,
      ),
      false,
    );

    // Staff invite sends USER notification to invitee and ORGANIZER notification to Org A
    const inviteeUser = await prisma.user.findUniqueOrThrow({
      where: { id: inviteeId },
      select: { phone: true },
    });
    const invRes = await orgReq(tokenA, orgAId)
      .post("/members/invites")
      .send({ phone: inviteeUser.phone, roleIds: [staffARoleId] });
    assert.equal(invRes.status, 201, JSON.stringify(invRes.body));
    staffInviteId = invRes.body.data.id as number;

    const inviteeNotifs = await request(app)
      .get("/api/v1/notifications")
      .set("Authorization", `Bearer ${tokenInvitee}`);
    assert.equal(inviteeNotifs.status, 200);
    assert.ok(
      inviteeNotifs.body.data.items.some(
        (n: NotificationPayload) =>
          n.scope === "USER" && n.type === "organizer_invite.received",
      ),
    );
  });

  test("Live Socket.IO isolation, spoofing rejection, workspace switch, and live role sync", async () => {
    const sockOwnerA = await connectSocket(socketUrl, {
      token: tokenA,
      organizerId: orgAId,
    });
    const sockOwnerB = await connectSocket(socketUrl, {
      token: tokenB,
      organizerId: orgBId,
    });
    const sockSpoof = await connectSocket(socketUrl, {
      token: tokenB,
      organizerId: orgAId, // unauthorized!
    });
    const sockStaffA = await connectSocket(socketUrl, {
      token: tokenStaffA,
      organizerId: orgAId,
    });
    activeSockets.push(sockOwnerA, sockOwnerB, sockSpoof, sockStaffA);

    const eventsA = collectNotifications(sockOwnerA);
    const eventsB = collectNotifications(sockOwnerB);
    const eventsSpoof = collectNotifications(sockSpoof);
    const eventsStaff = collectNotifications(sockStaffA);

    // Create a season in Org A -> Owner A receives, Owner B / Spoofer / Staff (games.view only) do NOT
    const s1 = await orgReq(tokenA, orgAId).post("/seasons").send({
      name: `فصل سوکت ۱ ${runTag}`,
      startDate: "1406/01/01",
      endDate: "1406/12/29",
      isActive: false,
    });
    assert.equal(s1.status, 201);
    await wait(250);

    assert.equal(
      eventsA.some((e) => e.type === "season.created" && e.organizerId === orgAId),
      true,
    );
    assert.equal(eventsB.length, 0);
    assert.equal(eventsSpoof.length, 0);
    assert.equal(eventsStaff.length, 0);

    // Live role grant: assign seasonViewerRoleId to Staff A -> immediately receives season.created
    const assignRes = await orgReq(tokenA, orgAId)
      .put(`/members/${staffAMemberId}/roles`)
      .send({ roleIds: [staffARoleId, seasonViewerRoleId] });
    assert.equal(assignRes.status, 200);
    await wait(150);
    eventsStaff.length = 0;

    const s2 = await orgReq(tokenA, orgAId).post("/seasons").send({
      name: `فصل سوکت ۲ ${runTag}`,
      startDate: "1407/01/01",
      endDate: "1407/12/29",
      isActive: false,
    });
    assert.equal(s2.status, 201);
    await wait(250);
    assert.equal(
      eventsStaff.some((e) => e.type === "season.created"),
      true,
      "Staff A should immediately receive season.created after role grant",
    );

    // Live role update removing seasons.view -> immediately stops receiving season.created
    const updateRoleRes = await orgReq(tokenA, orgAId)
      .put(`/roles/${seasonViewerRoleId}`)
      .send({ permissions: ["league-series.view"] });
    assert.equal(updateRoleRes.status, 200);
    await wait(150);
    eventsStaff.length = 0;

    const s3 = await orgReq(tokenA, orgAId).post("/seasons").send({
      name: `فصل سوکت ۳ ${runTag}`,
      startDate: "1408/01/01",
      endDate: "1408/12/29",
      isActive: false,
    });
    assert.equal(s3.status, 201);
    await wait(250);
    assert.equal(
      eventsStaff.some((e) => e.type === "season.created"),
      false,
      "Staff A should stop receiving season.created after permission removal",
    );

    // Live suspension: Staff A stops receiving ALL organizer notifications immediately
    const suspRes = await orgReq(tokenA, orgAId)
      .patch(`/members/${staffAMemberId}/status`)
      .send({ status: "SUSPENDED" });
    assert.equal(suspRes.status, 200);
    await wait(150);
    eventsStaff.length = 0;

    const serAfterSusp = await orgReq(tokenA, orgAId).post("/league-series").send({
      name: `سری بعد از تعلیق ${runTag}`,
      ageCategoryId,
    });
    assert.equal(serAfterSusp.status, 201);
    await wait(250);
    assert.equal(eventsStaff.length, 0);

    // organizer:subscribe rejects unauthorized switch and accepts own workspace
    const forbiddenAck = await sockOwnerB.emitWithAck(
      "organizer:subscribe",
      orgAId,
    );
    assert.equal(forbiddenAck.ok, false);
    assert.equal(forbiddenAck.error, "FORBIDDEN");

    const okAck = await sockOwnerB.emitWithAck("organizer:subscribe", orgBId);
    assert.equal(okAck.ok, true);
  });

  test("Dashboard and all 7 organizer reports enforce strict tenant & IDOR isolation", async () => {
    const dashA = await orgReq(tokenA, orgAId).get("/dashboard");
    assert.equal(dashA.status, 200, JSON.stringify(dashA.body));
    assert.equal(dashA.body.data.activeSeason.id, seasonAId);
    assert.equal(dashA.body.data.overview.activeOrganizationsCount, 1);
    assert.equal(dashA.body.data.overview.activeTeamsCount, 2);
    assert.equal(dashA.body.data.overview.activePlayersCount, 2);
    assert.equal(dashA.body.data.overview.openEditionsCount, 1);
    assert.equal(dashA.body.data.overview.finishedGamesInActiveSeason, 1);
    assert.equal(dashA.body.data.games.finished.length, 1);
    assert.equal(dashA.body.data.games.finished[0].gameId, gameAId);

    const playersA = await orgReq(tokenA, orgAId).get("/reports/players");
    assert.equal(playersA.status, 200);
    const playerAIds = playersA.body.data.items.map(
      (r: { userId: number }) => r.userId,
    );
    assert.ok(playerAIds.includes(playerAId));
    assert.equal(playerAIds.includes(playerBId), false);

    // Cross-tenant seasonId filter yields empty, never leaks Tenant B
    const playersCross = await orgReq(tokenA, orgAId).get(
      `/reports/players?seasonId=${seasonBId}`,
    );
    assert.equal(playersCross.status, 200);
    assert.equal(playersCross.body.data.total, 0);

    // Player game log: allowed for own player, 404 for Tenant B player
    const logOk = await orgReq(tokenA, orgAId).get(
      `/reports/players/${playerAId}/game-log`,
    );
    assert.equal(logOk.status, 200);
    assert.equal(logOk.body.data.items.length, 1);
    assert.equal(logOk.body.data.items[0].gameId, gameAId);

    const logIdor = await orgReq(tokenA, orgAId).get(
      `/reports/players/${playerBId}/game-log`,
    );
    assert.equal(logIdor.status, 404);

    // Teams report + IDOR on detail
    const teamsA = await orgReq(tokenA, orgAId).get("/reports/teams");
    assert.equal(teamsA.status, 200);
    const teamAIds = teamsA.body.data.items.map(
      (r: { teamId: number }) => r.teamId,
    );
    assert.ok(teamAIds.includes(teamA1Id));
    assert.equal(teamAIds.includes(teamB1Id), false);

    const teamDetailOk = await orgReq(tokenA, orgAId).get(
      `/reports/teams/${teamA1Id}/detail`,
    );
    assert.equal(teamDetailOk.status, 200);
    assert.equal(teamDetailOk.body.data.games.length, 1);

    const teamDetailIdor = await orgReq(tokenA, orgAId).get(
      `/reports/teams/${teamB1Id}/detail`,
    );
    assert.equal(teamDetailIdor.status, 404);

    // Competitions report
    const compA = await orgReq(tokenA, orgAId).get("/reports/competitions");
    assert.equal(compA.status, 200);
    const compEditionIds = compA.body.data.editions.map(
      (e: { editionId: number }) => e.editionId,
    );
    assert.ok(compEditionIds.includes(editionAId));
    assert.equal(compEditionIds.includes(editionBId), false);

    // Organizations report: ONLY clubA, never clubB
    const orgsA = await orgReq(tokenA, orgAId).get("/reports/organizations");
    assert.equal(orgsA.status, 200);
    const orgAIds = orgsA.body.data.items.map(
      (o: { organizationId: number }) => o.organizationId,
    );
    assert.deepEqual(orgAIds, [clubAId]);

    // Audit report: works for owner, forbidden for non-audit staff
    const auditOk = await orgReq(tokenA, orgAId).get("/reports/audit");
    assert.equal(auditOk.status, 200);
    // Re-activate staff A with games.view only to verify 403 on audit
    await orgReq(tokenA, orgAId)
      .patch(`/members/${staffAMemberId}/status`)
      .send({ status: "ACTIVE" });
    const auditForbidden = await orgReq(tokenStaffA, orgAId).get(
      "/reports/audit",
    );
    assert.equal(auditForbidden.status, 403);
  });

  test("Background jobs emit scoped organizer notifications and expire stale invites", async () => {
    const promoted = await advanceExpiredRegistrations(new Date("2026-06-01T12:00:00Z"));
    assert.ok(promoted >= 1);

    const blockedNotif = await prisma.notification.findFirst({
      where: {
        scope: "ORGANIZER",
        organizerId: orgAId,
        type: "league_edition.activation_blocked",
        entityId: editionABlockedId,
      },
    });
    assert.ok(blockedNotif, "Blocked edition should notify Tenant A");
    assert.equal(blockedNotif.requiredPermission, "leagues.update");

    const promotedNotif = await prisma.notification.findFirst({
      where: {
        scope: "ORGANIZER",
        organizerId: orgAId,
        type: "league_edition.auto_activated",
        entityId: editionAPromoteId,
      },
    });
    assert.ok(promotedNotif, "Auto-activated edition should notify Tenant A");

    const leakedToB = await prisma.notification.findFirst({
      where: {
        scope: "ORGANIZER",
        organizerId: orgBId,
        entityId: { in: [editionABlockedId, editionAPromoteId] },
      },
    });
    assert.equal(leakedToB, null);

    // Expire pending staff invite
    await prisma.organizerMemberInvite.update({
      where: { id: staffInviteId },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
    const expiredCount =
      await organizerInviteRequestsService.expireStaleOrganizerInvites(
        new Date(),
        { organizerId: orgAId },
      );
    assert.equal(expiredCount, 1);

    const invAfter = await prisma.organizerMemberInvite.findUniqueOrThrow({
      where: { id: staffInviteId },
    });
    assert.equal(invAfter.status, "EXPIRED");

    const expOrgNotif = await prisma.notification.findFirst({
      where: {
        scope: "ORGANIZER",
        organizerId: orgAId,
        type: "organizer_invite.expired",
        entityId: staffInviteId,
      },
    });
    assert.ok(expOrgNotif);

    const expUserNotif = await prisma.notification.findFirst({
      where: {
        scope: "USER",
        recipientUserId: inviteeId,
        type: "organizer_invite.expired",
        entityId: staffInviteId,
      },
    });
    assert.ok(expUserNotif);
  });

  test("Public reports and home enforce multi-tenant filters, seasonId guard, and exclude suspended organizers", async () => {
    // seasonId without organizerId -> 400
    const badReport = await request(app).get(
      `/api/v1/reports/leaders/players?seasonId=${seasonAId}`,
    );
    assert.equal(badReport.status, 400);

    const badHome = await request(app).get(
      `/api/v1/home?seasonId=${seasonAId}`,
    );
    assert.equal(badHome.status, 400);

    // Scoped by organizerId + seasonId
    const scopedPlayers = await request(app).get(
      `/api/v1/reports/leaders/players?organizerId=${orgAId}&seasonId=${seasonAId}`,
    );
    assert.equal(scopedPlayers.status, 200);
    assert.equal(scopedPlayers.body.data.items[0].userId, playerAId);

    // Scoped by province
    const byProvB = await request(app).get(
      `/api/v1/reports/leaders/players?province=${encodeURIComponent(provinceB)}`,
    );
    assert.equal(byProvB.status, 200);
    // Suspended organizer's player (77 pts) must be excluded; only playerB from active orgB appears
    assert.equal(
      byProvB.body.data.items.some((r: { totals: { points: number } }) => r.totals.points === 77),
      false,
    );
    assert.equal(byProvB.body.data.items[0].userId, playerBId);

    // Date range filter
    const inRange = await request(app).get(
      `/api/v1/reports/leaders/players?organizerId=${orgAId}&dateFrom=1405/09/01&dateTo=1405/09/18`,
    );
    assert.equal(inRange.status, 200);
    assert.equal(inRange.body.data.total, 2);

    const outOfRange = await request(app).get(
      `/api/v1/reports/leaders/players?organizerId=${orgAId}&dateFrom=1405/01/01&dateTo=1405/02/01`,
    );
    assert.equal(outOfRange.status, 200);
    assert.equal(outOfRange.body.data.total, 0);

    // Global /home returns season: null + period
    const globalHome = await request(app).get("/api/v1/home");
    assert.equal(globalHome.status, 200);
    assert.equal(globalHome.body.data.topLeaders.season, null);
    assert.ok(globalHome.body.data.topLeaders.period);

    // Scoped /home?organizerId=orgAId returns seasonA and only orgA games
    const scopedHome = await request(app).get(
      `/api/v1/home?organizerId=${orgAId}`,
    );
    assert.equal(scopedHome.status, 200);
    assert.equal(scopedHome.body.data.topLeaders.season.id, seasonAId);
    assert.equal(scopedHome.body.data.topLeaders.topScorer.userId, playerAId);
    assert.equal(
      scopedHome.body.data.recentResults.every(
        (g: { leagueEditionId: number }) => g.leagueEditionId === editionAId,
      ),
      true,
    );

    // Legacy /api/v1/admin/* non-regression
    const legacyNotifs = await request(app)
      .get("/api/v1/admin/notifications")
      .set("Authorization", `Bearer ${tokenSuperAdmin}`);
    assert.equal(legacyNotifs.status, 200);

    const legacyDash = await request(app)
      .get("/api/v1/admin/reports/dashboard")
      .set("Authorization", `Bearer ${tokenSuperAdmin}`);
    assert.equal(legacyDash.status, 200);
  });
});
