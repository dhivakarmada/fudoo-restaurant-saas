"use client";
import { useState } from "react";
import { Copy } from "lucide-react";
import { Button, Dialog, SelectField } from "@repo/ui";
import { useStore } from "@/lib/store";
import { toast } from "@/lib/toast";
import { useBranch } from "./branch-context";

/** Menus, categories, kitchen stations and stock belong to ONE branch. In the "All branches" view, pick which branch you are editing. */
export function useMenuBranch() {
  const { branchId, branches } = useBranch(), [local, setLocal] = useState(""), isAll = branchId === "all", eff = !isAll ? branchId : branches.some((b) => b.id === local) ? local : branches[0]?.id ?? "";
  return { branchId: eff, branches, isAll, setLocal, name: branches.find((b) => b.id === eff)?.name ?? "" };
}
export function MenuBranchPicker({ m }: { m: ReturnType<typeof useMenuBranch> }) {
  if (!m.isAll || m.branches.length < 2) return null;
  return <div className="mb-4 max-w-xs"><SelectField label="Editing the menu of" value={m.branchId} onChange={(e) => m.setLocal(e.target.value)} options={m.branches.map((b) => ({ value: b.id, label: b.name }))} /></div>;
}
export function CopyMenuButton({ toBranch }: { toBranch: string }) {
  const branches = useStore((s) => s.branches) ?? [], copy = useStore((s) => s.copyMenu), [open, setOpen] = useState(false), [from, setFrom] = useState(""), [busy, setBusy] = useState(false), others = branches.filter((b) => b.id !== toBranch);
  if (others.length === 0) return null;
  return (<>
    <Button onClick={() => { setFrom(others[0]!.id); setOpen(true); }}><Copy size={16} aria-hidden />Copy menu from…</Button>
    <Dialog open={open} onClose={() => setOpen(false)} title="Copy a menu" footer={<><Button onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" disabled={busy} onClick={async () => { setBusy(true); const n = await copy(from, toBranch); setBusy(false); if (n >= 0) { toast(n ? `${n} dishes copied` : "Nothing new to copy. All dishes already exist."); setOpen(false); } }}>{busy ? "Copying…" : "Copy menu"}</Button></>}>
      <SelectField label="Copy from branch" value={from} onChange={(e) => setFrom(e.target.value)} options={others.map((b) => ({ value: b.id, label: b.name }))} />
      <p className="text-ink-2">Dishes, categories and kitchen stations are copied into {branches.find((b) => b.id === toBranch)?.name}. Dishes that already exist there are skipped, and the two menus stay independent afterwards.</p>
    </Dialog>
  </>);
}
