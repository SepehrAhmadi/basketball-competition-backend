import leagueRegistrationRequestsAdminService, {
  type AdminRegistrationRequestsQuery,
} from "../admin/league-registration-requests.admin.service.ts";
import { organizerScope } from "../../../../authz/tenant-scope.ts";

function listRequests(
  organizerId: number,
  query: AdminRegistrationRequestsQuery,
) {
  return leagueRegistrationRequestsAdminService.listRequests(
    query,
    organizerScope(organizerId),
  );
}

function getSummary(organizerId: number) {
  return leagueRegistrationRequestsAdminService.getSummary(
    organizerScope(organizerId),
  );
}

function approveRequest(
  organizerId: number,
  requestId: number,
  reviewerUserId: number,
) {
  return leagueRegistrationRequestsAdminService.approveRequest(
    requestId,
    reviewerUserId,
    organizerScope(organizerId),
  );
}

function rejectRequest(
  organizerId: number,
  requestId: number,
  input: { responseNote?: string },
  reviewerUserId: number,
) {
  return leagueRegistrationRequestsAdminService.rejectRequest(
    requestId,
    input,
    reviewerUserId,
    organizerScope(organizerId),
  );
}

function cancelInvite(
  organizerId: number,
  requestId: number,
  actorUserId: number,
) {
  return leagueRegistrationRequestsAdminService.cancelInvite(
    requestId,
    actorUserId,
    organizerScope(organizerId),
  );
}

export default {
  listRequests,
  getSummary,
  approveRequest,
  rejectRequest,
  cancelInvite,
};
