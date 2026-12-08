import "dotenv/config";
import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import prisma from "../../../config/db.config.ts";
import { registerSchema } from "../auth/auth.validation.ts";
import authService from "../auth/auth.service.ts";
import userService, { softDeleteUser } from "./user.service.ts";
import adminUsersService from "./admin/users.admin.service.ts";
import AppError from "../../../utils/appError.ts";

describe("User soft-delete archival, nationalId, open-league lock & restore", () => {
  const tag = String(Date.now()).slice(-6);
  const createdUserIds: number[] = [];
  const cleanupIds: {
    leagueTeamMemberId?: number;
    leagueTeamId?: number;
    leagueEditionId?: number;
    cutoffId?: number;
    ageCategoryId?: number;
    leagueSeriesId?: number;
    teamSeasonMemberId?: number;
    teamId?: number;
    seasonId?: number;
    organizationId?: number;
  } = {};

  after(async () => {
    if (cleanupIds.leagueTeamMemberId) {
      await prisma.leagueTeamMember.deleteMany({
        where: { id: cleanupIds.leagueTeamMemberId },
      });
    }
    if (cleanupIds.leagueTeamId) {
      await prisma.leagueTeam.deleteMany({
        where: { id: cleanupIds.leagueTeamId },
      });
    }
    if (cleanupIds.leagueEditionId) {
      await prisma.leagueEdition.deleteMany({
        where: { id: cleanupIds.leagueEditionId },
      });
    }
    if (cleanupIds.cutoffId) {
      await prisma.ageCategoryCutoff.deleteMany({
        where: { id: cleanupIds.cutoffId },
      });
    }
    if (cleanupIds.leagueSeriesId) {
      await prisma.leagueSeries.deleteMany({
        where: { id: cleanupIds.leagueSeriesId },
      });
    }
    if (cleanupIds.ageCategoryId) {
      await prisma.ageCategory.deleteMany({
        where: { id: cleanupIds.ageCategoryId },
      });
    }
    if (cleanupIds.teamSeasonMemberId) {
      await prisma.teamSeasonMember.deleteMany({
        where: { id: cleanupIds.teamSeasonMemberId },
      });
    }
    if (cleanupIds.teamId) {
      await prisma.team.deleteMany({ where: { id: cleanupIds.teamId } });
    }
    if (cleanupIds.seasonId) {
      await prisma.season.deleteMany({ where: { id: cleanupIds.seasonId } });
    }
    if (cleanupIds.organizationId) {
      await prisma.organization.deleteMany({
        where: { id: cleanupIds.organizationId },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.userRole.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await prisma.$disconnect();
  });

  it("requires a 10-digit numeric nationalId in registerSchema", () => {
    const missing = registerSchema.safeParse({
      fullName: "Test User",
      phone: `0999${tag}0`,
      email: `val_${tag}@example.com`,
      password: "Password123",
      roles: ["PLAYER"],
    });
    assert.equal(missing.success, false);

    const invalid = registerSchema.safeParse({
      fullName: "Test User",
      phone: `0999${tag}0`,
      email: `val_${tag}@example.com`,
      nationalId: "12345abcde",
      password: "Password123",
      roles: ["PLAYER"],
    });
    assert.equal(invalid.success, false);

    const valid = registerSchema.safeParse({
      fullName: "Test User",
      phone: `0999${tag}0`,
      email: `val_${tag}@example.com`,
      nationalId: `9900${tag}`,
      password: "Password123",
      roles: ["PLAYER"],
    });
    assert.equal(valid.success, true);
  });

  it("rejects duplicate phone/email/nationalId with 409, allows reuse after soft-delete, authenticates only active user, and supports conflict-aware restore", async () => {
    const phone1 = `0991${tag}1`;
    const email1 = `u1_${tag}@example.com`;
    const nid1 = `9100${tag}`;

    // 1. Register user 1
    const user1 = await authService.register({
      fullName: `Original User ${tag}`,
      phone: phone1,
      email: email1,
      nationalId: nid1,
      password: "Password123",
      roles: ["PLAYER"],
    });
    createdUserIds.push(user1.id);

    // 2. Duplicate nationalId throws 409 AppError (not 500 P2002)
    await assert.rejects(
      () =>
        authService.register({
          fullName: `Dup User ${tag}`,
          phone: `0992${tag}2`,
          email: `dup_${tag}@example.com`,
          nationalId: nid1,
          password: "Password123",
          roles: ["PLAYER"],
        }),
      (err: unknown) => err instanceof AppError && err.statusCode === 409,
    );

    // 3. Soft-delete user 1 -> archives phone/email/nationalId and clears unique columns
    await softDeleteUser(user1.id);
    const deletedRow = await prisma.user.findUnique({ where: { id: user1.id } });
    assert.equal(deletedRow?.status, "DELETED");
    assert.equal(deletedRow?.phone, null);
    assert.equal(deletedRow?.email, null);
    assert.equal(deletedRow?.nationalId, null);
    assert.equal(deletedRow?.archivedPhone, phone1);
    assert.equal(deletedRow?.archivedEmail, email1);
    assert.equal(deletedRow?.archivedNationalId, nid1);
    assert.ok(deletedRow?.deletedAt instanceof Date);

    // 4. Conflict-free restore works and then re-delete frees fields again
    const restoredClean = await adminUsersService.adminRestoreUser(user1.id, {});
    assert.equal(restoredClean.status, "ACTIVE");
    assert.equal(restoredClean.phone, phone1);
    assert.equal(restoredClean.email, email1);
    assert.equal(restoredClean.nationalId, nid1);
    assert.equal(restoredClean.archivedPhone, null);

    await softDeleteUser(user1.id);

    // 5. Re-register with the freed phone/email/nationalId -> creates a new independent userId
    const user2 = await authService.register({
      fullName: `New User ${tag}`,
      phone: phone1,
      email: email1,
      nationalId: nid1,
      password: "Password456",
      roles: ["COACH"],
    });
    createdUserIds.push(user2.id);
    assert.notEqual(user2.id, user1.id);

    // 6. Login hits only the active user2
    const loginRes = await authService.login({
      identifier: phone1,
      password: "Password456",
    });
    assert.equal(loginRes.user.id, user2.id);

    // 7. Admin detail on deleted user1 reports restoreConflicts pointing to user2
    const adminDetail = await adminUsersService.getAdminUserById(user1.id);
    assert.equal(adminDetail.restoreConflicts?.phone?.userId, user2.id);
    assert.equal(adminDetail.restoreConflicts?.email?.userId, user2.id);
    assert.equal(adminDetail.restoreConflicts?.nationalId?.userId, user2.id);

    // 8. Attempting restore without replacements throws 409
    await assert.rejects(
      () => adminUsersService.adminRestoreUser(user1.id, {}),
      (err: unknown) => err instanceof AppError && err.statusCode === 409,
    );

    // 9. Restoring with replacement values succeeds
    const altPhone = `0993${tag}3`;
    const altEmail = `u1_restored_${tag}@example.com`;
    const altNid = `9300${tag}`;
    const restoredWithAlt = await adminUsersService.adminRestoreUser(user1.id, {
      phone: altPhone,
      email: altEmail,
      nationalId: altNid,
    });
    assert.equal(restoredWithAlt.status, "ACTIVE");
    assert.equal(restoredWithAlt.phone, altPhone);
    assert.equal(restoredWithAlt.email, altEmail);
    assert.equal(restoredWithAlt.nationalId, altNid);
    assert.equal(restoredWithAlt.archivedPhone, null);
  });

  it("blocks user deletion when the user is an active member in an open league", async () => {
    const user = await authService.register({
      fullName: `League Locked User ${tag}`,
      phone: `0994${tag}4`,
      email: `locked_${tag}@example.com`,
      nationalId: `9400${tag}`,
      password: "Password123",
      roles: ["PLAYER"],
    });
    createdUserIds.push(user.id);

    const org = await prisma.organization.create({
      data: { name: `Test Org ${tag}` },
    });
    cleanupIds.organizationId = org.id;

    const team = await prisma.team.create({
      data: { organizationId: org.id, name: `Test Team ${tag}` },
    });
    cleanupIds.teamId = team.id;

    const season = await prisma.season.create({
      data: {
        name: `Test Season ${tag}`,
        startDate: new Date("2026-01-01"),
        endDate: new Date("2026-12-31"),
        isActive: true,
      },
    });
    cleanupIds.seasonId = season.id;

    const ageCategory = await prisma.ageCategory.create({
      data: { name: `Test AgeCat ${tag}` },
    });
    cleanupIds.ageCategoryId = ageCategory.id;

    const cutoff = await prisma.ageCategoryCutoff.create({
      data: {
        ageCategoryId: ageCategory.id,
        seasonId: season.id,
        minBirthDate: new Date("2000-01-01"),
      },
    });
    cleanupIds.cutoffId = cutoff.id;

    const series = await prisma.leagueSeries.create({
      data: { name: `Test Series ${tag}`, ageCategoryId: ageCategory.id },
    });
    cleanupIds.leagueSeriesId = series.id;

    const edition = await prisma.leagueEdition.create({
      data: {
        seriesId: series.id,
        ageCategoryCutoffId: cutoff.id,
        status: "ACTIVE",
      },
    });
    cleanupIds.leagueEditionId = edition.id;

    const tsm = await prisma.teamSeasonMember.create({
      data: {
        teamId: team.id,
        seasonId: season.id,
        userId: user.id,
        organizationId: org.id,
        role: "PLAYER",
      },
    });
    cleanupIds.teamSeasonMemberId = tsm.id;

    const leagueTeam = await prisma.leagueTeam.create({
      data: { leagueEditionId: edition.id, teamId: team.id },
    });
    cleanupIds.leagueTeamId = leagueTeam.id;

    const ltm = await prisma.leagueTeamMember.create({
      data: { leagueTeamId: leagueTeam.id, teamSeasonMemberId: tsm.id },
    });
    cleanupIds.leagueTeamMemberId = ltm.id;

    // Profile exposes lock
    const profile = await userService.getOwnProfile(user.id);
    assert.equal(profile.lock?.code, "IN_OPEN_LEAGUE");

    // Self-delete and admin-delete both reject with 409
    await assert.rejects(
      () => userService.deleteOwnAccount(user.id),
      (err: unknown) => err instanceof AppError && err.statusCode === 409,
    );
    await assert.rejects(
      () => adminUsersService.adminDeleteUser(user.id),
      (err: unknown) => err instanceof AppError && err.statusCode === 409,
    );
  });
});
