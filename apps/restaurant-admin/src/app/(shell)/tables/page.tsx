"use client";
import { useState } from "react";
import { Download, LayoutGrid, List, Plus, QrCode, RefreshCw } from "lucide-react";
import { Button, DataTable, Dialog, EmptyState, PageHeader, SelectField, StatusBadge, TextField, cn, type Column } from "@repo/ui";
import { useStore, newId, type Table } from "@/lib/store";
import { tableQrPdf } from "@/lib/pdf";
import { toast } from "@/lib/toast";
import { useBranch } from "@/components/shell/branch-context";
import { BillDialog, useLive, type BillTarget } from "@repo/live";

export default function TablesPage() {
  const rawTables = useStore((s) => s.tables) ?? [], profileName = useStore((s) => s.profile?.name) ?? "", branches = useStore((s) => s.branches) ?? [], save = useStore((s) => s.save), tableQr = useStore((s) => s.tableQr), { branchId } = useBranch(), { sessions, requests } = useLive(branchId === "all" ? "" : branchId), [bill, setBill] = useState<BillTarget | null>(null);
  const tables = rawTables.map((t) => { const n = Number(t.number), s = sessions.find((x) => x.branchId === t.branchId && x.table === n), wantsBill = requests.some((r) => r.branchId === t.branchId && r.table === n && r.type === "BILL" && r.status !== "RESOLVED"); return { ...t, activeOrders: s?.orders ?? 0, sessionId: s?.id, status: (wantsBill ? "BILL_REQUESTED" : s ? "OCCUPIED" : "FREE") as Table["status"] }; });
  const [view, setView] = useState<"grid" | "list">("grid"), [filter, setFilter] = useState("ALL"), [selId, setSelId] = useState<string | null>(null), [busy, setBusy] = useState(false), [confirmRegen, setConfirmRegen] = useState(false);
  const [adding, setAdding] = useState(false), [num, setNum] = useState(""), [cap, setCap] = useState("4"), [br, setBr] = useState(""), [errs, setErrs] = useState<{ num?: string; cap?: string }>({});
  const scoped = tables.filter((t) => branchId === "all" || t.branchId === branchId), rows = scoped.filter((t) => filter === "ALL" || t.status === filter), sel = tables.find((t) => t.id === selId);
  const bn = (id: string) => branches.find((b) => b.id === id)?.name ?? "";
  const withQr = scoped.filter((t) => t.qrActive && t.qrToken);
  const create = async () => {
    const e: typeof errs = {}, c = Number(cap), n = Number(num), target = branchId === "all" ? br || branches[0]?.id : branchId;
    if (!Number.isInteger(n) || n < 1 || n > 999) e.num = "Enter a table number (1–999)."; if (!Number.isInteger(c) || c < 1 || c > 20) e.cap = "Seats must be 1–20."; setErrs(e); if (Object.keys(e).length) return;
    if (await save("tables", { id: newId(), branchId: target, number: n, capacity: c })) { toast(`Table ${String(n).padStart(2, "0")} added. Generate its QR next.`); setAdding(false); setNum(""); setCap("4"); }
  };
  const generate = async (t: Table, action: "generate" | "regenerate" | "revoke") => { setBusy(true); const ok = await tableQr(t.id, action); setBusy(false); if (ok) toast(action === "revoke" ? `Table ${t.number} QR deactivated` : `QR ready for Table ${t.number}`); setConfirmRegen(false); };
  const pdf = async (list: Table[], name: string) => { setBusy(true); try { await tableQrPdf(list, name); } catch { toast("Couldn’t create the PDF. Try again.", "bad"); } setBusy(false); };
  const cols: Column<Table>[] = [
    { key: "n", header: "Table", cell: (t) => <b>Table {t.number}</b>, sort: (t) => t.number }, ...(branchId === "all" && branches.length > 1 ? [{ key: "b", header: "Branch", cell: (t: Table) => bn(t.branchId) }] : []), { key: "c", header: "Seats", cell: (t) => t.capacity },
    { key: "s", header: "Status", cell: (t) => <StatusBadge status={t.status} /> }, { key: "q", header: "QR", cell: (t) => (t.qrActive && t.qrToken ? "Ready" : t.qrToken ? "Deactivated" : "Not generated") },
  ];
  return (
    <>
      <PageHeader title="Tables" description="Add tables, generate each table’s QR code, and download it as a PDF to print."
        actions={<><div className="w-40"><SelectField label="" aria-label="Status" value={filter} onChange={(e) => setFilter(e.target.value)} options={[{ value: "ALL", label: "All tables" }, { value: "FREE", label: "Free" }, { value: "OCCUPIED", label: "Occupied" }, { value: "BILL_REQUESTED", label: "Bill requested" }]} /></div>
          <div className="flex overflow-hidden rounded-field border border-line">{(["grid", "list"] as const).map((v) => <button key={v} aria-label={`${v} view`} aria-pressed={view === v} onClick={() => setView(v)} className={cn("grid h-9 w-9 place-items-center", view === v ? "bg-accent-soft text-accent" : "bg-surface")}>{v === "grid" ? <LayoutGrid size={16} /> : <List size={16} />}</button>)}</div>
          {withQr.length > 0 && <Button disabled={busy} onClick={() => pdf(withQr, "table-qr-codes.pdf")}><Download size={16} aria-hidden />All QR PDFs</Button>}
          <Button variant="primary" onClick={() => { setErrs({}); setBr(branches[0]?.id ?? ""); setAdding(true); }}><Plus size={16} aria-hidden />Add table</Button></>} />
      {scoped.length === 0 ? <EmptyState title="No tables yet" text="Add your first table, then generate its QR code."><Button variant="primary" onClick={() => { setErrs({}); setBr(branches[0]?.id ?? ""); setAdding(true); }}><Plus size={16} aria-hidden />Add table</Button></EmptyState> : view === "grid" ? (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">{rows.map((t) => (
          <button key={t.id} onClick={() => setSelId(t.id)} className="rounded-card border border-line bg-surface p-4 text-left hover:bg-surface-2">
            <div className="flex items-center justify-between"><span className="text-[22px] font-semibold">{t.number}</span><QrCode size={16} className={t.qrActive && t.qrToken ? "text-accent" : "text-muted"} aria-label={t.qrActive && t.qrToken ? "QR ready" : "No QR"} /></div>
            <p className="mb-2 text-xs text-ink-2">{t.capacity} seats{branchId === "all" && branches.length > 1 ? ` · ${bn(t.branchId)}` : ""}</p><StatusBadge status={t.status} /></button>))}</div>
      ) : <DataTable rows={rows} columns={cols} rowKey={(t) => t.id} onRowClick={(t) => setSelId(t.id)} pageSize={10} />}
      <Dialog open={adding} onClose={() => setAdding(false)} title="Add table" footer={<><Button onClick={() => setAdding(false)}>Cancel</Button><Button variant="primary" onClick={create}>Add table</Button></>}>
        {branchId === "all" && branches.length > 1 && <SelectField label="Branch" value={br} onChange={(e) => setBr(e.target.value)} options={branches.map((b) => ({ value: b.id, label: b.name }))} />}
        <TextField label="Table number" type="number" value={num} onChange={(e) => setNum(e.target.value)} error={errs.num} placeholder="13" /><TextField label="Seats" type="number" value={cap} onChange={(e) => setCap(e.target.value)} error={errs.cap} /></Dialog>
      <Dialog open={!!sel} onClose={() => { setSelId(null); setConfirmRegen(false); }} title={sel ? `Table ${sel.number}` : ""}>
        {sel && <>
          <div className="flex items-center gap-2"><StatusBadge status={sel.status} /><span className="text-ink-2">{sel.capacity} seats · {bn(sel.branchId)}</span></div>
          {sel.sessionId && <Button onClick={() => setBill({ sessionId: sel.sessionId, title: `Table ${sel.number}`, branch: bn(sel.branchId) })}>Open the bill for this table</Button>}
          {sel.qrToken && sel.qrActive ? <><div className="rounded-card bg-ok-bg p-3 text-ok">A QR code is active for this table.</div>
            {confirmRegen ? <div className="rounded-card bg-warn-bg p-3 text-warn">The old printed QR will stop working. Create a new one?<div className="mt-2 flex gap-2"><Button variant="primary" disabled={busy} onClick={() => generate(sel, "regenerate")}>Create new QR</Button><Button onClick={() => setConfirmRegen(false)}>Cancel</Button></div></div> :
              <div className="flex flex-wrap gap-2"><Button variant="primary" disabled={busy} onClick={() => pdf([sel], `table-${sel.number}.pdf`)}><Download size={16} aria-hidden />Download PDF</Button><Button onClick={() => setConfirmRegen(true)}><RefreshCw size={16} aria-hidden />New QR</Button><Button onClick={() => generate(sel, "revoke")}>Deactivate</Button></div>}
            <p className="text-xs text-ink-2">The PDF has the table number and its QR code only, one A5 page, ready to print.</p></>
            : <><div className="flex flex-col items-center gap-2 rounded-card bg-surface-2 py-8 text-center text-ink-2"><QrCode size={32} aria-hidden /><p>{sel.qrToken ? "This table’s QR is deactivated. Scans are rejected." : "No QR code yet for this table."}</p></div>
              <Button variant="primary" disabled={busy} onClick={() => generate(sel, "generate")}>{sel.qrToken ? "Generate a new QR" : "Generate QR code"}</Button></>}
        </>}
      </Dialog>
      <BillDialog target={bill} restaurant={profileName} onClose={() => setBill(null)} canForce />
    </>
  );
}
