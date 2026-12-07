"use client";
import { useState } from "react";
import { Badge, Button, DataTable, Dialog, EmptyState, PageHeader, StatusTabs, TextAreaField, type Column } from "@repo/ui";
import { useStore, type Ticket } from "@/lib/store";

const TONE = { OPEN: "warn", IN_PROGRESS: "info", RESOLVED: "ok" } as const, LABEL = { OPEN: "Open", IN_PROGRESS: "In progress", RESOLVED: "Resolved" } as const;
export default function SupportPage() {
  const { tickets, post } = useStore(), [tab, setTab] = useState("ALL"), [sel, setSel] = useState<string | null>(null), [reply, setReply] = useState("");
  const rows = tickets.filter((t) => tab === "ALL" || t.status === tab), t = tickets.find((x) => x.id === sel);
  const cols: Column<Ticket>[] = [{ key: "i", header: "Ticket", cell: (x) => <b>{x.id}</b> }, { key: "r", header: "Restaurant", cell: (x) => x.restaurant }, { key: "s", header: "Subject", cell: (x) => x.subject }, { key: "p", header: "Priority", cell: (x) => <Badge tone={x.priority === "HIGH" ? "bad" : "info"}>{x.priority.toLowerCase()}</Badge> }, { key: "st", header: "Status", cell: (x) => <Badge tone={TONE[x.status]}>{LABEL[x.status]}</Badge> }, { key: "c", header: "Opened", cell: (x) => x.created }];
  return (
    <>
      <PageHeader title="Support tickets" description="Tickets restaurant owners send from their dashboard. Replies appear there." />
      <StatusTabs value={tab} onChange={setTab} tabs={[["ALL", "All"], ["OPEN", "Open"], ["IN_PROGRESS", "In progress"], ["RESOLVED", "Resolved"]].map(([id, label]) => ({ id: id!, label: label!, count: id === "ALL" ? tickets.length : tickets.filter((x) => x.status === id).length }))} />
      {tickets.length === 0 ? <EmptyState title="No tickets yet" text="When a restaurant owner contacts support, it shows up here." /> : <DataTable rows={rows} columns={cols} rowKey={(x) => x.id} onRowClick={(x) => setSel(x.id)} emptyText="No tickets in this view." />}
      <Dialog side open={!!t} onClose={() => setSel(null)} title={t ? `${t.id} · ${t.subject}` : ""} footer={t && <>{t.status !== "RESOLVED" ? <Button onClick={() => void post("tickets/status", { id: t.id, status: "RESOLVED" }, "Ticket resolved")}>Mark resolved</Button> : <Button onClick={() => void post("tickets/status", { id: t.id, status: "OPEN" }, "Ticket reopened")}>Reopen</Button>}</>}>
        {t && <><p className="text-ink-2">{t.restaurant}</p><div className="space-y-2">{t.messages.map((m, i) => <div key={i} className={m.role === "platform" ? "ml-6 rounded-card bg-accent-soft p-3" : "mr-6 rounded-card bg-surface-2 p-3"}><p className="mb-0.5 text-xs font-semibold text-ink-2">{m.role === "platform" ? "Support" : m.from}</p><p className="whitespace-pre-wrap">{m.text}</p></div>)}</div>
          <TextAreaField label="Reply" value={reply} onChange={(e) => setReply(e.target.value)} /><Button variant="primary" disabled={reply.trim().length < 2} onClick={async () => { if (await post("tickets/reply", { id: t.id, text: reply }, "Reply sent")) setReply(""); }}>Send reply</Button></>}
      </Dialog>
    </>
  );
}
