import formatAdminService from "../admin/format.admin.service.ts";
import type { FormatInput } from "../lib/format.rules.ts";
import { organizerScope } from "../../../../authz/tenant-scope.ts";

function getFormat(organizerId: number, editionId: number) {
  return formatAdminService.getFormat(editionId, organizerScope(organizerId));
}

function updateFormat(
  organizerId: number,
  editionId: number,
  input: FormatInput,
) {
  return formatAdminService.updateFormat(
    editionId,
    input,
    organizerScope(organizerId),
  );
}

export default { getFormat, updateFormat };
