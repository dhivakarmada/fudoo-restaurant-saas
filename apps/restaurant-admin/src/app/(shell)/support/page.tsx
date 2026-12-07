"use client";
import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { Badge, Button, DataTable, Dialog, EmptyState, PageHeader, SelectField, Skeleton, TextAreaField, TextField, type Column } from "@repo/ui";
import { api, usePlatform } from "@repo/live";
import { toast } from "@/lib/toast";

interface Ticket { id: string; subject: string; priority: string; status: string; created: string; messages: { from: string; role: string; text: string; at: number }[] }
export default function SupportPage() {
  const platform = usePlatform(), [list, setList] = useState<Ticket[] | null>(null), [open, setOpen] = useState<string | null>(null), [nw, setNw] = useState<{ subject: string; body: string; priority: string } | null>(null), [err, setErr] = useState(""), [reply, setReply] = useState("");
  const load = async () => { const r = await api<Ticket[]>("/api/support/tickets"); if (r.ok) setList(r.data); };
  useEffect(() => { void load(); }, []);
  const t = list?.find((x) => x.id === open);
  const create = async () => { if (!nw) return; const r = await api<Ticket[]>("/api/support/tickets", nw); if (r.ok) { setList(r.data); setNw(null); setErr(""); toast("Ticket sent to " + platform.name); } else setErr(r.message); };
  const send = async () => { if (!t || reply.trim().length < 2) return; const r = await api(`/api/support/tickets/${t.id}/reply`, { text: reply }); if (r.ok) { setReply(""); void load(); } else toast(r.message, "bad"); };
  const cols: Column<Ticket>[] = [{ key: "i", header: "Ticket", cell: (x) => <b>{x.id}</b> }, { key: "s", header: "Subject", cell: (x) => x.subject }, { key: "p", header: "Priority", cell: (x) => x.priority.toLowerCase() }, { key: "st", header: "Status", cell: (x) => <Badge tone={x.status === "RESOLVED" ? "ok" : x.status === "OPEN" ? "warn" : "info"}>{x.status === "IN_PROGRESS" ? "In progress" : x.status[0] + x.status.slice(1).toLowerCase()}</Badge> }, { key: "c", header: "Opened", cell: (x) => x.created }];
  return (
    <>
      <PageHeader title="Support" description={`Questions about your plan, billing or setup go to the ${platform.name} team.`} actions={<Button variant="primary" onClick={() => { setErr(""); setNw({ subject: "", body: "", priority: "NORMAL" }); }}><Plus size={16} aria-hidden />New ticket</Button>} />
      {list === null ? <Skeleton className="h-40" /> : list.length === 0 ? <EmptyState title="No tickets yet" text="When you contact support, your conversations appear here." /> : <DataTable rows={list} columns={cols} rowKey={(x) => x.id} onRowClick={(x) => setOpen(x.id)} />}
      <Dialog open={!!nw} onClose={() => setNw(null)} title="New support ticket" footer={<><Button onClick={() => setNw(null)}>Cancel</Button><Button variant="primary" onClick={create}>Send</Button></>}>
        {nw && <><TextField label="Subject" value={nw.subject} onChange={(e) => setNw({ ...nw, subject: e.target.value })} /><SelectField label="Priority" value={nw.priority} onChange={(e) => setNw({ ...nw, priority: e.target.value })} options={[{ value: "LOW", label: "Low" }, { value: "NORMAL", label: "Normal" }, { value: "HIGH", label: "High: service is affected" }]} /><TextAreaField label="How can we help?" value={nw.body} onChange={(e) => setNw({ ...nw, body: e.target.value })} error={err} /><p className="text-xs text-ink-2">Never include passwords, recovery keys or payment secrets in a ticket.</p></>}
      </Dialog>
      <Dialog side open={!!t} onClose={() => setOpen(null)} title={t ? `${t.id} · ${t.subject}` : ""}>
        {t && <><div className="space-y-2">{t.messages.map((m, i) => <div key={i} className={m.role === "platform" ? "ml-6 rounded-card bg-accent-soft p-3" : "mr-6 rounded-card bg-surface-2 p-3"}><p className="mb-0.5 text-xs font-semibold text-ink-2">{m.role === "platform" ? `${platform.name} support` : m.from} · {new Date(m.at).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false })}</p><p className="whitespace-pre-wrap">{m.text}</p></div>)}</div>
          <TextAreaField label="Reply" value={reply} onChange={(e) => setReply(e.target.value)} /><Button variant="primary" onClick={send}>Send reply</Button></>}
      </Dialog>
    </>
  );
}
