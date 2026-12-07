"use client";
import { useEffect, useMemo, useState } from "react";
import { Button, DataTable, Dialog, EmptyState, PageHeader, SearchField, Skeleton, type Column } from "@repo/ui";
import { api } from "@repo/live";
import { money } from "@/lib/format";
import { toast } from "@/lib/toast";

interface Customer { id: string; name: string; phoneMasked: string; orders: number; spend: number; last: number; ref: string }
export default function CustomersPage() {
  const [list, setList] = useState<Customer[] | null>(null), [q, setQ] = useState(""), [sel, setSel] = useState<Customer | null>(null), [phone, setPhone] = useState(""), [err, setErr] = useState("");
  useEffect(() => { void (async () => { const r = await api<Customer[]>("/api/admin/customers"); if (r.ok) setList(r.data); else setErr(r.message); })(); }, []);
  const rows = useMemo(() => (list ?? []).filter((c) => c.name.toLowerCase().includes(q.toLowerCase())), [list, q]);
  const cols: Column<Customer>[] = [{ key: "n", header: "Customer", sort: (c) => c.name, cell: (c) => <b>{c.name}</b> }, { key: "p", header: "Phone", cell: (c) => c.phoneMasked }, { key: "o", header: "Orders", sort: (c) => c.orders, cell: (c) => c.orders }, { key: "s", header: "Total spend", align: "right", sort: (c) => c.spend, cell: (c) => money(c.spend) }, { key: "l", header: "Last order", cell: (c) => new Date(c.last).toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) }];
  const reveal = async () => { if (!sel) return; const r = await api<{ phone: string }>(`/api/orders/${sel.ref}/reveal-phone`, {}); if (r.ok) setPhone(r.data.phone); else toast(r.message, "bad"); };
  return (
    <>
      <PageHeader title="Customers" description="Guests who ordered with a name. Phone numbers are hidden until you choose to reveal one (each reveal is logged)." actions={<SearchField value={q} onChange={setQ} placeholder="Search by name" />} />
      {err ? <p role="alert" className="text-bad">{err}</p> : list === null ? <Skeleton className="h-48" /> : list.length === 0 ? <EmptyState title="No customers yet" text="Guests who give their name and phone (takeaway or online payment) appear here after their first order." /> : <DataTable rows={rows} columns={cols} rowKey={(c) => c.id} onRowClick={(c) => { setSel(c); setPhone(""); }} emptyText="No customers match your search." />}
      <Dialog open={!!sel} onClose={() => setSel(null)} title={sel?.name ?? ""}>{sel && <><dl className="grid grid-cols-2 gap-4">{[["Orders", String(sel.orders)], ["Total spend", money(sel.spend)], ["Average order", money(Math.round(sel.spend / sel.orders))]].map(([k, v]) => <div key={k}><dt className="text-xs text-ink-2">{k}</dt><dd className="font-semibold">{v}</dd></div>)}<div><dt className="text-xs text-ink-2">Phone</dt><dd className="font-semibold">{phone || sel.phoneMasked}</dd></div></dl>{!phone && sel.phoneMasked !== "—" && <Button onClick={reveal}>Reveal number</Button>}</>}</Dialog>
    </>
  );
}
