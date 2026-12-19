import { Router } from "express";
import validate from "../../middleware/validate.ts";
import verifyJWT from "../../middleware/auth/verifyJWT.middleware.ts";
import { attachActor } from "../../middleware/auth/attachActor.middleware.ts";
import createUploader from "../../middleware/upload/createUploader.ts";
import { writeActionLimiter } from "../../middleware/rateLimit.middleware.ts";
import uploadConfig from "../../config/upload.config.ts";
import teamsValidation from "./teams.validation.ts";
import teamsController from "./teams.controller.ts";

const router = Router();

const teamLogoUploader = createUploader({
  destination: "team-logos",
  ...uploadConfig.teamLogo,
});

// ─── Authenticated reads ─────────────────────────────────────────────────

router.get(
  "/",
  verifyJWT,
  attachActor,
  validate(teamsValidation.listTeamsQuerySchema, "query"),
  teamsController.listTeams,
);

router.get(
  "/:teamId",
  verifyJWT,
  attachActor,
  validate(teamsValidation.teamIdParamSchema, "params"),
  teamsController.getTeam,
);

router.get(
  "/:teamId/roster",
  verifyJWT,
  attachActor,
  validate(teamsValidation.teamIdParamSchema, "params"),
  validate(teamsValidation.rosterQuerySchema, "query"),
  teamsController.getRoster,
);

// ─── Protected mutations ──────────────────────────────────────────────────

router.post(
  "/",
  verifyJWT,
  writeActionLimiter,
  attachActor,
  teamLogoUploader.single("logo"),
  validate(teamsValidation.createTeamSchema),
  teamsController.createTeam,
);

router.put(
  "/:teamId",
  verifyJWT,
  writeActionLimiter,
  attachActor,
  validate(teamsValidation.teamIdParamSchema, "params"),
  teamLogoUploader.single("logo"),
  validate(teamsValidation.updateTeamSchema),
  teamsController.updateTeam,
);

router.delete(
  "/:teamId",
  verifyJWT,
  attachActor,
  validate(teamsValidation.teamIdParamSchema, "params"),
  teamsController.deleteTeam,
);

router.put(
  "/:teamId/logo",
  verifyJWT,
  writeActionLimiter,
  attachActor,
  validate(teamsValidation.teamIdParamSchema, "params"),
  teamLogoUploader.single("logo"),
  teamsController.updateLogo,
);

router.post(
  "/:teamId/roster",
  verifyJWT,
  attachActor,
  validate(teamsValidation.teamIdParamSchema, "params"),
  validate(teamsValidation.addRosterMemberSchema),
  teamsController.addRosterMember,
);

router.put(
  "/:teamId/roster/:memberId",
  verifyJWT,
  attachActor,
  validate(teamsValidation.rosterMemberParamSchema, "params"),
  validate(teamsValidation.updateRosterMemberSchema),
  teamsController.updateRosterMember,
);

router.delete(
  "/:teamId/roster/:memberId",
  verifyJWT,
  attachActor,
  validate(teamsValidation.rosterMemberParamSchema, "params"),
  validate(teamsValidation.removeRosterMemberSchema),
  teamsController.removeRosterMember,
);

router.post(
  "/:teamId/roster/:memberId/leave",
  verifyJWT,
  attachActor,
  validate(teamsValidation.rosterMemberParamSchema, "params"),
  validate(teamsValidation.removeRosterMemberSchema),
  teamsController.leaveRosterMember,
);

export default router;
