"use client";
import { Button, EmptyState, PageHeader, Skeleton, StatusBadge } from "@repo/ui";
import { api, clock, minutesSince, useLive, useNow } from "@repo/live";
import { toast } from "@/lib/toast";
import { useBranch } from "@/components/shell/branch-context";

const REQ = { CALL_WAITER: "Waiter called", BILL: "Bill requested", ASSIST: "Needs assistance" } as const;
export default function RequestsPage() {
  const { branchId, branches } = useBranch(), { requests, waiters, loading } = useLive(branchId === "all" ? "" : branchId), now = useNow(10000), bn = (id: string) => branches.find((b) => b.id === id)?.name ?? "";
  const act = async (id: string, a: "assign" | "resolve", body: unknown = {}) => { const r = await api(`/api/requests/${id}/${a}`, body); if (!r.ok) toast(r.message, "bad"); else toast(a === "assign" ? "Reassigned" : "Marked done"); };
  const open = requests.filter((r) => r.status !== "RESOLVED").sort((a, b) => a.createdAt - b.createdAt);
  return (
    <>
      <PageHeader title="Table requests" description="Call waiter, bill and help requests. Each is assigned to an on-duty waiter automatically; managers can reassign or close them." />
      {loading ? <Skeleton className="h-40" /> : open.length === 0 ? <EmptyState title="No open requests" text="Customers’ requests from their table QR appear here." /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{open.map((r) => { const ws = waiters.filter((w) => w.onDuty && w.branchIds.includes(r.branchId) && w.id !== r.assignedTo); return (
          <section key={r.id} className={`rounded-card border p-5 ${r.escalated ? "border-bad bg-bad-bg" : "border-line bg-surface"}`}>
            <div className="flex items-start justify-between gap-2"><div><p className="text-[22px] font-semibold leading-tight">Table {String(r.table).padStart(2, "0")}</p><p className="text-ink-2">{REQ[r.type]}{branches.length > 1 ? ` · ${bn(r.branchId)}` : ""}</p></div><StatusBadge status={r.status === "ACKNOWLEDGED" ? "PREPARING" : "NEW"} /></div>
            <p className="mt-2 text-xs text-ink-2">{clock(r.createdAt)} · {minutesSince(r.createdAt, now)} min ago · {r.assignedName ? `${r.assignedName}${r.status === "ACKNOWLEDGED" ? " is on the way" : " notified"}` : "nobody assigned"}</p>
            <div className="mt-3 flex flex-wrap gap-2">{ws.map((w) => <Button key={w.id} onClick={() => act(r.id, "assign", { userId: w.id })}>Give to {w.name}</Button>)}<Button variant="primary" onClick={() => act(r.id, "resolve")}>Mark done</Button></div></section>); })}</div>)}
    </>
  );
}
