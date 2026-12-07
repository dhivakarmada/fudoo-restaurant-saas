import { useQuery } from "@tanstack/react-query";
import type { DateRange } from "@repo/types";
import { fetchDashboard } from "@/lib/api";

export const useDashboard = (branch: string, range: DateRange) => useQuery({ queryKey: ["dashboard", branch, range], queryFn: () => fetchDashboard(branch, range), refetchInterval: 20000 });
