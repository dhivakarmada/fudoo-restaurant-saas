"use client";
import { createContext, useContext, useState } from "react";
import { useStore } from "@/lib/store";
import { useAdmin } from "./admin-context";

/** "all" = combined view (owners only). Branch managers are pinned to their own branch(es). */
const Ctx = createContext<{ branchId: string; setBranchId: (id: string) => void; branches: { id: string; name: string }[]; canSeeAll: boolean; label: string } | null>(null);
export function BranchProvider({ children }: { children: React.ReactNode }) {
  const branches = useStore((s) => s.branches) ?? [], { isOwner } = useAdmin(), canSeeAll = isOwner || branches.length > 1;
  const [pick, setPick] = useState(""), valid = branches.some((b) => b.id === pick) || (pick === "all" && canSeeAll), branchId = valid ? pick : canSeeAll ? "all" : branches[0]?.id ?? "";
  const label = branchId === "all" ? "All branches" : branches.find((b) => b.id === branchId)?.name ?? "";
  return <Ctx.Provider value={{ branchId, setBranchId: setPick, branches, canSeeAll, label }}>{children}</Ctx.Provider>;
}
export function useBranch() { const v = useContext(Ctx); if (!v) throw new Error("useBranch must be used inside BranchProvider"); return v; }
