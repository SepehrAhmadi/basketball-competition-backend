import "dotenv/config";
import bcrypt from "bcrypt";
import prisma from "../config/db.config.ts";
import { loadGroupedBracketSeedData } from "../modules/competition/brackets/lib/brackets.queries.ts";
import { evaluateBracketCreate } from "../modules/competition/brackets/lib/brackets.rules.ts";
import { resolveLegacyDefaultOrganizerId } from "../authz/tenant-scope.ts";

const ORG_CLUB_NAMES = [
  { org: "باشگاه بسکتبال آذرخش تهران", team: "آذرخش تهران", city: "تهران" },
  { org: "باشگاه بسکتبال عقاب اصفهان", team: "عقاب اصفهان", city: "اصفهان" },
  { org: "باشگاه بسکتبال شاهین شیراز", team: "شاهین شیراز", city: "شیراز" },
  { org: "باشگاه بسکتبال توفان مشهد", team: "توفان مشهد", city: "مشهد" },
  { org: "باشگاه بسکتبال سهند تبریز", team: "سهند تبریز", city: "تبریز" },
  { org: "باشگاه بسکتبال کارون اهواز", team: "کارون اهواز", city: "اهواز" },
  { org: "باشگاه بسکتبال خزر رشت", team: "خزر رشت", city: "رشت" },
  { org: "باشگاه بسکتبال الوند همدان", team: "الوند همدان", city: "همدان" },
  { org: "باشگاه بسکتبال زاگرس کرمانشاه", team: "زاگرس کرمانشاه", city: "کرمانشاه" },
  { org: "باشگاه بسکتبال کویر یزد", team: "کویر یزد", city: "یزد" },
  { org: "باشگاه بسکتبال سپهر کرج", team: "سپهر کرج", city: "کرج" },
  { org: "باشگاه بسکتبال اروند آبادان", team: "اروند آبادان", city: "آبادان" },
  { org: "باشگاه بسکتبال پارس گرگان", team: "پارس گرگان", city: "گرگان" },
  { org: "باشگاه بسکتبال ستاره قم", team: "ستاره قم", city: "قم" },
  { org: "باشگاه بسکتبال کیان اراک", team: "کیان اراک", city: "اراک" },
  { org: "باشگاه بسکتبال دماوند ساری", team: "دماوند ساری", city: "ساری" },
];

const FIRST_NAMES = [
  "امیرحسین",
  "محمدرضا",
  "علیرضا",
  "سینا",
  "پارسا",
  "کیان",
  "آرش",
  "مهرداد",
  "پویا",
  "دانیال",
  "فرهاد",
  "شایان",
  "سهیل",
  "نیما",
  "رامتین",
  "بهنام",
];

const LAST_NAMES = [
  "محمدی",
  "حسینی",
  "کریمی",
  "رضایی",
  "موسوی",
  "احمدی",
  "جعفری",
  "نوری",
  "صادقی",
  "باقری",
  "زارعی",
  "مرادی",
  "اکبری",
  "کاظمی",
  "شریفی",
  "طاهری",
];

const POSITIONS = ["PG", "SG", "SF", "PF", "C"] as const;
const GROUP_NAMES = ["گروه A", "گروه B", "گروه C", "گروه D"] as const;

async function main() {
  const runTag = String(Date.now()).slice(-6);
  const passwordHash = await bcrypt.hash("Test@1234", 10);

  let userSeq = 0;
  const nextUserIdentity = (roleTag: string) => {
    userSeq += 1;
    const seqStr = String(userSeq).padStart(4, "0");
    return {
      email: `test.${runTag}.${roleTag}.${seqStr}@example.com`,
      phone: `09${runTag.slice(-5)}${seqStr}`,
      nationalId: `${runTag}${seqStr}`,
    };
  };

  console.log(`Starting bracket-ready test seed (runTag: ${runTag})...`);

  const seeded = await prisma.$transaction(
    async (tx) => {
      // 1. Season & Organizer
      let season = await tx.season.findFirst({
        where: { isActive: true },
        orderBy: { id: "desc" },
      });
      const organizerId = season
        ? season.organizerId
        : await resolveLegacyDefaultOrganizerId(tx);
      if (!season) {
        season = await tx.season.create({
          data: {
            organizerId,
            name: `فصل آزمایشی ${runTag}`,
            startDate: new Date("2026-03-21"),
            endDate: new Date("2027-03-20"),
            isActive: true,
          },
        });
      }

      // 2. AgeCategory & Cutoff
      const ageCategory = await tx.ageCategory.create({
        data: {
          name: `بزرگسالان تست براکت ${runTag}`,
        },
      });

      const cutoff = await tx.ageCategoryCutoff.create({
        data: {
          ageCategoryId: ageCategory.id,
          seasonId: season.id,
          minBirthDate: new Date("1995-01-01"),
        },
      });

      // 3. LeagueSeries & LeagueEdition
      const leagueSeries = await tx.leagueSeries.create({
        data: {
          organizerId,
          name: `لیگ برتر بسکتبال (تست ${runTag})`,
          ageCategoryId: ageCategory.id,
          status: "ACTIVE",
        },
      });

      const leagueEdition = await tx.leagueEdition.create({
        data: {
          organizerId,
          seriesId: leagueSeries.id,
          ageCategoryCutoffId: cutoff.id,
          status: "ACTIVE",
          format: "GROUPS_KNOCKOUT",
          groupRoundType: "ONE_ROUND",
          defaultQualifiersPerGroup: 2,
          winPoints: 2,
          lossPoints: 1,
          startDate: new Date("2026-10-01"),
          endDate: new Date("2027-02-01"),
          rosterDeadline: new Date("2026-09-25"),
          description: "لیگ تستی ۱۶ تیمی (۴ گروه ۴ تیمی) آماده مرحله ساخت براکت",
        },
      });

      // 4. Create 16 Organizations, Managers, Teams, Coaches, and 12 Players each
      const createdTeams: Array<{
        organizationId: number;
        teamId: number;
        teamName: string;
        leagueTeamId: number;
      }> = [];

      for (let i = 0; i < ORG_CLUB_NAMES.length; i += 1) {
        const club = ORG_CLUB_NAMES[i];
        const mgrId = nextUserIdentity("mgr");

        const managerUser = await tx.user.create({
          data: {
            fullName: `مدیر ${club.team}`,
            email: mgrId.email,
            phone: mgrId.phone,
            nationalId: mgrId.nationalId,
            passwordHash,
            status: "ACTIVE",
          },
        });

        const organization = await tx.organization.create({
          data: {
            name: club.org,
            city: club.city,
            phone: mgrId.phone,
            email: mgrId.email,
            description: `سازمان و باشگاه ${club.team}`,
            status: "ACTIVE",
          },
        });

        await tx.organizationManager.create({
          data: {
            organizationId: organization.id,
            userId: managerUser.id,
          },
        });

        const team = await tx.team.create({
          data: {
            organizationId: organization.id,
            name: club.team,
            foundedDate: new Date("2020-01-01"),
            status: "ACTIVE",
          },
        });

        const leagueTeam = await tx.leagueTeam.create({
          data: {
            leagueEditionId: leagueEdition.id,
            teamId: team.id,
            status: "ACTIVE",
          },
        });

        // Head Coach
        const coachId = nextUserIdentity("coach");
        const coachUser = await tx.user.create({
          data: {
            fullName: `سرمربی ${FIRST_NAMES[i % FIRST_NAMES.length]} ${LAST_NAMES[(i + 3) % LAST_NAMES.length]}`,
            email: coachId.email,
            phone: coachId.phone,
            nationalId: coachId.nationalId,
            passwordHash,
            birthDate: new Date("1984-05-15"),
            status: "ACTIVE",
          },
        });

        await tx.userRole.create({
          data: { userId: coachUser.id, role: "COACH" },
        });

        await tx.coach.create({
          data: { userId: coachUser.id, degree: "LEVEL_2" },
        });

        const coachMember = await tx.teamMember.create({
          data: {
            teamId: team.id,
            userId: coachUser.id,
            organizationId: organization.id,
            role: "COACH",
            isHeadCoach: true,
            status: "ACTIVE",
          },
        });

        await tx.leagueTeamMember.create({
          data: {
            leagueTeamId: leagueTeam.id,
            teamMemberId: coachMember.id,
            userId: coachUser.id,
            role: "COACH",
            isHeadCoach: true,
            status: "ACTIVE",
          },
        });

        // 12 Players
        for (let j = 0; j < 12; j += 1) {
          const pId = nextUserIdentity("ply");
          const firstName = FIRST_NAMES[(i + j) % FIRST_NAMES.length];
          const lastName = LAST_NAMES[(i * 3 + j) % LAST_NAMES.length];
          const birthYear = 1998 + (j % 6);
          const birthMonth = String((j % 12) + 1).padStart(2, "0");
          const birthDay = String(((i + j) % 28) + 1).padStart(2, "0");

          const playerUser = await tx.user.create({
            data: {
              fullName: `${firstName} ${lastName}`,
              email: pId.email,
              phone: pId.phone,
              nationalId: pId.nationalId,
              passwordHash,
              birthDate: new Date(`${birthYear}-${birthMonth}-${birthDay}`),
              status: "ACTIVE",
            },
          });

          await tx.userRole.create({
            data: { userId: playerUser.id, role: "PLAYER" },
          });

          await tx.player.create({
            data: {
              userId: playerUser.id,
              height: 180 + ((i + j * 3) % 28),
              positions: {
                create: [{ position: POSITIONS[j % POSITIONS.length]! }],
              },
            },
          });

          const teamMember = await tx.teamMember.create({
            data: {
              teamId: team.id,
              userId: playerUser.id,
              organizationId: organization.id,
              role: "PLAYER",
              jerseyNumber: j + 4, // 4..15
              isHeadCoach: false,
              status: "ACTIVE",
            },
          });

          await tx.leagueTeamMember.create({
            data: {
              leagueTeamId: leagueTeam.id,
              teamMemberId: teamMember.id,
              userId: playerUser.id,
              role: "PLAYER",
              jerseyNumber: j + 4,
              isHeadCoach: false,
              status: "ACTIVE",
            },
          });
        }

        createdTeams.push({
          organizationId: organization.id,
          teamId: team.id,
          teamName: team.name,
          leagueTeamId: leagueTeam.id,
        });
      }

      // 5. Create 4 Groups of 4 Teams & Complete Round-Robin Games
      const groupSummaries: Array<{ groupId: number; name: string; teamNames: string[] }> = [];

      for (let gIdx = 0; gIdx < 4; gIdx += 1) {
        const group = await tx.group.create({
          data: {
            leagueEditionId: leagueEdition.id,
            name: GROUP_NAMES[gIdx],
            qualifiersOverride: null,
          },
        });

        const groupTeams = createdTeams.slice(gIdx * 4, gIdx * 4 + 4);
        for (const gt of groupTeams) {
          await tx.groupTeam.create({
            data: {
              groupId: group.id,
              leagueTeamId: gt.leagueTeamId,
            },
          });
        }

        // 6 ONE_ROUND games: team[a] beats team[b] for all 0 <= a < b < 4
        // Gives clean 3-0, 2-1, 1-2, 0-3 standings with distinct differentials across groups
        let gameCounter = 0;
        for (let a = 0; a < 4; a += 1) {
          for (let b = a + 1; b < 4; b += 1) {
            gameCounter += 1;
            const day = String(gameCounter + gIdx * 2).padStart(2, "0");
            const homeScore = 88 - a * 3 + gIdx * 2 + (b - a) * 2;
            const awayScore = 70 - b * 2 + gIdx;

            await tx.game.create({
              data: {
                leagueEditionId: leagueEdition.id,
                groupId: group.id,
                homeLeagueTeamId: groupTeams[a].leagueTeamId,
                awayLeagueTeamId: groupTeams[b].leagueTeamId,
                status: "FINISHED",
                resultType: "NORMAL",
                homeScore,
                awayScore,
                scheduledDate: new Date(`2026-10-${day}`),
                scheduledTime: `${16 + (gameCounter % 4)}:00`,
              },
            });
          }
        }

        groupSummaries.push({
          groupId: group.id,
          name: group.name,
          teamNames: groupTeams.map((t) => t.teamName),
        });
      }

      return {
        seasonId: season.id,
        ageCategoryId: ageCategory.id,
        leagueSeriesId: leagueSeries.id,
        leagueEditionId: leagueEdition.id,
        createdTeams,
        groupSummaries,
      };
    },
    { timeout: 60000 },
  );

  // 6. Verify bracket readiness using actual competition logic
  const edition = await prisma.leagueEdition.findUniqueOrThrow({
    where: { id: seeded.leagueEditionId },
  });
  const groupedSeedData = await loadGroupedBracketSeedData(edition);
  const bracketDenial = evaluateBracketCreate({
    status: edition.status,
    format: edition.format,
    hasBracket: false,
    groupsReady: groupedSeedData.groupsReady,
    qualifierCount: groupedSeedData.seeds.length,
  });

  if (!groupedSeedData.groupsReady || groupedSeedData.seeds.length !== 8 || bracketDenial !== null) {
    throw new Error(
      `Verification failed: groupsReady=${groupedSeedData.groupsReady}, seeds=${groupedSeedData.seeds.length}, denial=${bracketDenial}`,
    );
  }

  console.log("\n=== Seed Completed & Verified ===");
  console.log(`Season ID:        ${seeded.seasonId}`);
  console.log(`Age Category ID:  ${seeded.ageCategoryId}`);
  console.log(`League Series ID: ${seeded.leagueSeriesId}`);
  console.log(`League Edition ID:${seeded.leagueEditionId}`);
  console.log(`Organizations:    16 | Teams: 16 | Players: 192 | Coaches: 16`);
  console.log(`Groups:           4 x 4 teams | Group Games Finished: 24`);
  console.log(`Bracket Ready:    ${groupedSeedData.groupsReady} (Denial: ${bracketDenial ?? "NONE"})`);
  console.log("\n--- Qualified Seeds (Top 2 per Group) ---");
  for (const s of groupedSeedData.seeds) {
    console.log(
      `Seed #${s.seed}: ${s.team.name} (${s.groupName}, Rank ${s.rankInGroup}) | W-L: ${s.won}-${s.lost} | Pts: ${s.points} | Diff: ${s.difference}`,
    );
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error("Seed failed:", error);
    await prisma.$disconnect();
    process.exit(1);
  });
