import bracketsAdminService from "../admin/brackets.admin.service.ts";
import type {
  BracketSlot,
  BracketStatus,
} from "../../../../prisma/generated/prisma/enums.ts";
import type { BestOfValue } from "../lib/brackets.rules.ts";
import { organizerScope } from "../../../../authz/tenant-scope.ts";

interface CreateBracketInput {
  defaultBestOf?: BestOfValue;
  roundBestOf?: Record<string, BestOfValue>;
  seeds?: number[];
}

interface SwapSlotTarget {
  seriesId: number;
  slot: BracketSlot;
}

function getBracket(organizerId: number, editionId: number) {
  return bracketsAdminService.getBracket(editionId, organizerScope(organizerId));
}

function previewBracket(organizerId: number, editionId: number) {
  return bracketsAdminService.previewBracket(
    editionId,
    organizerScope(organizerId),
  );
}

function createBracket(
  organizerId: number,
  editionId: number,
  input: CreateBracketInput,
) {
  return bracketsAdminService.createBracket(
    editionId,
    input,
    organizerScope(organizerId),
  );
}

function updateRoundBestOf(
  organizerId: number,
  editionId: number,
  roundNumber: number,
  bestOf: BestOfValue,
) {
  return bracketsAdminService.updateRoundBestOf(
    editionId,
    roundNumber,
    bestOf,
    organizerScope(organizerId),
  );
}

function swapSlots(
  organizerId: number,
  editionId: number,
  input: { first: SwapSlotTarget; second: SwapSlotTarget },
) {
  return bracketsAdminService.swapSlots(
    editionId,
    input,
    organizerScope(organizerId),
  );
}

function updateBracketStatus(
  organizerId: number,
  editionId: number,
  status: BracketStatus,
) {
  return bracketsAdminService.updateBracketStatus(
    editionId,
    status,
    organizerScope(organizerId),
  );
}

function deleteBracket(organizerId: number, editionId: number) {
  return bracketsAdminService.deleteBracket(
    editionId,
    organizerScope(organizerId),
  );
}

export default {
  getBracket,
  previewBracket,
  createBracket,
  updateRoundBestOf,
  swapSlots,
  updateBracketStatus,
  deleteBracket,
};
