"use client";
import { useState } from "react";
import { Plus } from "lucide-react";
import { Badge, Button, DataTable, Dialog, EmptyState, PageHeader, SelectField, Switch, TextAreaField, TextField, type Column } from "@repo/ui";
import { useStore, type Announcement } from "@/lib/store";

export default function AnnouncementsPage() {
  const { announcements, plans, post } = useStore(), [ed, setEd] = useState<Announcement | null>(null), [err, setErr] = useState("");
  const cols: Column<Announcement>[] = [{ key: "t", header: "Title", cell: (a) => <b>{a.title}</b> }, { key: "a", header: "Audience", cell: (a) => (a.audience === "ALL" ? "All restaurants" : plans.find((p) => p.id === a.audience)?.name ?? a.audience) }, { key: "s", header: "Status", cell: (a) => <Badge tone={a.published ? "ok" : "info"}>{a.published ? "Published" : "Draft"}</Badge> }, { key: "d", header: "Date", cell: (a) => a.date || "—" },
    { key: "x", header: "", align: "right", cell: (a) => <Button onClick={() => void post("announcements/delete", { id: a.id }, "Announcement deleted")}>Delete</Button> }];
  const save = async () => { if (!ed) return; const r = await post("announcements/save", { announcement: ed }, ed.published ? "Announcement published" : "Draft saved"); if (r) { setEd(null); setErr(""); } else setErr("Add a title (3+ characters) and a message (5+)."); };
  return (
    <>
      <PageHeader title="Announcements" description="Published announcements appear as a banner in restaurant dashboards." actions={<Button variant="primary" onClick={() => { setErr(""); setEd({ id: "", title: "", body: "", audience: "ALL", published: true, date: "" }); }}><Plus size={16} aria-hidden />New announcement</Button>} />
      {announcements.length === 0 ? <EmptyState title="No announcements" text="Tell restaurants about maintenance, new features or plan changes." /> : <DataTable rows={announcements} columns={cols} rowKey={(a) => a.id} onRowClick={(a) => { setErr(""); setEd(a); }} />}
      <Dialog open={!!ed} onClose={() => setEd(null)} title={ed?.id ? "Edit announcement" : "New announcement"} footer={<><Button onClick={() => setEd(null)}>Cancel</Button><Button variant="primary" onClick={save}>Save</Button></>}>
        {ed && <><TextField label="Title" value={ed.title} onChange={(e) => setEd({ ...ed, title: e.target.value })} /><TextAreaField label="Message" value={ed.body} onChange={(e) => setEd({ ...ed, body: e.target.value })} error={err} />
          <SelectField label="Audience" value={ed.audience} onChange={(e) => setEd({ ...ed, audience: e.target.value })} options={[{ value: "ALL", label: "All restaurants" }, ...plans.map((p) => ({ value: p.id, label: `${p.name} plan only` }))]} />
          <div className="flex items-center justify-between"><span>Published</span><Switch checked={ed.published} label="Published" onChange={(v) => setEd({ ...ed, published: v })} /></div></>}
      </Dialog>
    </>
  );
}
