import { queryOrganizerDashboard } from "../../reports/lib/reports.admin.queries.ts";

async function getDashboard(organizerId: number) {
  return queryOrganizerDashboard(organizerId);
}

export default {
  getDashboard,
};
