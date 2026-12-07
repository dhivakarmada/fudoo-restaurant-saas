import type { DashboardData, DateRange } from "@repo/types";
import { api } from "@repo/live";

/** GET /api/admin/stats: scoped by the server to the signed-in user's tenant and branches. */
export async function fetchDashboard(branch: string, range: DateRange): Promise<DashboardData> {
  const r = await api<DashboardData>(`/api/admin/stats?branch=${encodeURIComponent(branch || "all")}&range=${range}`);
  if (!r.ok) throw new Error(r.message);
  return r.data;
}
