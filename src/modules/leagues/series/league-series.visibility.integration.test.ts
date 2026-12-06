import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import jwt from "jsonwebtoken";
import request from "supertest";

const hasIntegrationConfig = Boolean(
  process.env.DATABASE_USER !== undefined &&
    process.env.DATABASE_PASSWORD !== undefined &&
    process.env.DATABASE_NAME &&
    process.env.DATABASE_HOST &&
    process.env.DATABASE_PORT &&
    process.env.ACCESS_TOKEN_SECRET,
);

if (!hasIntegrationConfig) {
  test("inactive series is hidden from /me lists", { skip: "Test database/JWT configuration is not set" }, () => {});
  test("inactive series is hidden from public and manager paths", { skip: "Test database/JWT configuration is not set" }, () => {});
} else {
  const [{ default: app }, { default: prisma }] = await Promise.all([
    import("../../../app.ts"),
    import("../../../config/db.config.ts"),
  ]);

  let fixture: {
    userId: number;
    seriesId: number;
    editionId: number;
  } | undefined;
  let accessToken = "";

  before(async () => {
    const suffix = `${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const user = await prisma.user.create({
      data: {
        fullName: `Visibility Test ${suffix}`,
        phone: `+1999${Date.now()}${Math.floor(Math.random() * 1000)}`,
        email: `visibility-${suffix}@example.test`,
        passwordHash: "test-only",
      },
    });
    const organization = await prisma.organization.create({
      data: { name: `Visibility Test Org ${suffix}` },
    });
    await prisma.organizationManager.create({
      data: { organizationId: organization.id, userId: user.id },
    });
    const team = await prisma.team.create({
      data: { organizationId: organization.id, name: `Visibility Test Team ${suffix}` },
    });
    const season = await prisma.season.create({
      data: {
        name: `Visibility Test Season ${suffix}`,
        startDate: new Date("2025-01-01T00:00:00.000Z"),
        endDate: new Date("2025-12-31T00:00:00.000Z"),
      },
    });
    const ageCategory = await prisma.ageCategory.create({
      data: { name: `Visibility Test Category ${suffix}` },
    });
    const cutoff = await prisma.ageCategoryCutoff.create({
      data: {
        ageCategoryId: ageCategory.id,
        seasonId: season.id,
        minBirthDate: new Date("2000-01-01T00:00:00.000Z"),
      },
    });
    const series = await prisma.leagueSeries.create({
      data: {
        name: `Visibility Test Series ${suffix}`,
        ageCategoryId: ageCategory.id,
        status: "INACTIVE",
      },
    });
    const edition = await prisma.leagueEdition.create({
      data: {
        seriesId: series.id,
        ageCategoryCutoffId: cutoff.id,
        status: "ACTIVE",
      },
    });
    await prisma.leagueTeam.create({
      data: { leagueEditionId: edition.id, teamId: team.id },
    });

    fixture = { userId: user.id, seriesId: series.id, editionId: edition.id };
    accessToken = jwt.sign(
      { userId: user.id, roles: [], adminLevel: null, permissions: [] },
      process.env.ACCESS_TOKEN_SECRET!,
    );
  });

  after(async () => {
    if (fixture) {
      const edition = await prisma.leagueEdition.findUnique({
        where: { id: fixture.editionId },
        select: { seriesId: true, ageCategoryCutoffId: true },
      });
      const cutoff = edition
        ? await prisma.ageCategoryCutoff.findUnique({
            where: { id: edition.ageCategoryCutoffId },
            select: { seasonId: true, ageCategoryId: true },
          })
        : null;
      const team = await prisma.leagueTeam.findFirst({
        where: { leagueEditionId: fixture.editionId },
        select: { teamId: true },
      });
      const organization = team
        ? await prisma.team.findUnique({
            where: { id: team.teamId },
            select: { organizationId: true },
          })
        : null;

      await prisma.leagueTeam.deleteMany({ where: { leagueEditionId: fixture.editionId } });
      await prisma.leagueEdition.deleteMany({ where: { id: fixture.editionId } });
      await prisma.leagueSeries.deleteMany({ where: { id: fixture.seriesId } });
      if (edition) {
        await prisma.ageCategoryCutoff.deleteMany({
          where: { id: edition.ageCategoryCutoffId },
        });
      }
      if (cutoff) {
        await prisma.season.deleteMany({ where: { id: cutoff.seasonId } });
        await prisma.ageCategory.deleteMany({ where: { id: cutoff.ageCategoryId } });
      }
      if (organization) {
        await prisma.organizationManager.deleteMany({
          where: { organizationId: organization.organizationId },
        });
        await prisma.team.deleteMany({ where: { organizationId: organization.organizationId } });
        await prisma.organization.deleteMany({ where: { id: organization.organizationId } });
      }
      await prisma.user.deleteMany({ where: { id: fixture.userId } });
    }
    await prisma.$disconnect();
  });

  test("inactive series is hidden from /me lists", async () => {
    assert.ok(fixture);
    const authorization = `Bearer ${accessToken}`;
    const [seriesResponse, editionsResponse] = await Promise.all([
      request(app)
        .get("/api/v1/league-series/me?page=1&pageSize=20")
        .set("Authorization", authorization)
        .expect(200),
      request(app)
        .get("/api/v1/league-editions/me?page=1&pageSize=20")
        .set("Authorization", authorization)
        .expect(200),
    ]);

    assert.equal(
      (seriesResponse.body.data.items as { series: { id: number } }[]).some(
        (item) => item.series.id === fixture!.seriesId,
      ),
      false,
    );
    assert.equal(
      (editionsResponse.body.data.items as { edition: { id: number } }[]).some(
        (item) => item.edition.id === fixture!.editionId,
      ),
      false,
    );
  });

  test("inactive series is hidden from public and manager paths", async () => {
    assert.ok(fixture);
    const authorization = `Bearer ${accessToken}`;

    await request(app)
      .get(`/api/v1/league-series/${fixture.seriesId}`)
      .expect(404);
    await request(app)
      .get(`/api/v1/league-editions/${fixture.editionId}`)
      .expect(404);
    await request(app)
      .get(`/api/v1/league-editions/${fixture.editionId}/my-teams`)
      .set("Authorization", authorization)
      .expect(404);
  });
}
