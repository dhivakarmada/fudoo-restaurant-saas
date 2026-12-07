"use client";
import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { Button, DataTable, PageHeader, SearchField, type Column } from "@repo/ui";
import { useStore, type AuditEntry } from "@/lib/store";
import { download, toCsv } from "@/lib/download";

export default function AuditPage() {
  const audit = useStore((s) => s.audit), [q, setQ] = useState("");
  const rows = useMemo(() => audit.filter((a) => `${a.actor} ${a.action} ${a.target}`.toLowerCase().includes(q.toLowerCase())), [audit, q]);
  const cols: Column<AuditEntry>[] = [{ key: "t", header: "When", cell: (a) => a.at, sort: (a) => a.at }, { key: "a", header: "Actor", cell: (a) => a.actor }, { key: "ac", header: "Action", cell: (a) => <b>{a.action}</b> }, { key: "tg", header: "Target", cell: (a) => a.target }];
  return (
    <>
      <PageHeader title="Audit logs" description="Every platform and restaurant-admin change, newest first. Entries can’t be edited." actions={<><SearchField value={q} onChange={setQ} placeholder="Search logs" /><Button onClick={() => download("audit-log.csv", toCsv([["When", "Actor", "Action", "Target"], ...rows.map((a) => [a.at, a.actor, a.action, a.target])]), "text/csv")}><Download size={16} aria-hidden />Export CSV</Button></>} />
      <DataTable rows={rows} columns={cols} rowKey={(a) => a.id} pageSize={10} emptyText="No log entries match." />
    </>
  );
}
