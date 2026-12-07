"use client";
import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { Button, CheckField, DataTable, Dialog, PageHeader, SearchField, SelectField, StatusBadge, TextField, type Column } from "@repo/ui";
import { newId, useStore, type InvItem } from "@/lib/store";
import { FeatureGate } from "@/components/shell/feature-gate";
import { MenuBranchPicker, useMenuBranch } from "@/components/shell/menu-branch";
import { toast } from "@/lib/toast";

const REASONS_IN = ["Delivery received", "Correction"], REASONS_OUT = ["Used in kitchen", "Wastage", "Correction"];

export default function InventoryPage() {
  const allInv = useStore((s) => s.inventory) ?? [], mb = useMenuBranch(), inventory = allInv.filter((i) => i.branchId === mb.branchId), save = useStore((s) => s.save), adjustStock = useStore((s) => s.adjustStock);
  const [q, setQ] = useState(""), [low, setLow] = useState(false);
  const [adj, setAdj] = useState<InvItem | null>(null), [dir, setDir] = useState<"in" | "out">("in"), [amt, setAmt] = useState(""), [reason, setReason] = useState(REASONS_IN[0]!), [aErr, setAErr] = useState("");
  const [add, setAdd] = useState<{ name: string; unit: string; stock: string; reorder: string } | null>(null), [errs, setErrs] = useState<Record<string, string>>({});
  const isLow = (i: InvItem) => i.stock <= i.reorder;
  const rows = useMemo(() => inventory.filter((i) => i.name.toLowerCase().includes(q.toLowerCase()) && (!low || isLow(i))), [inventory, q, low]);
  const lowCount = inventory.filter(isLow).length;
  const doAdjust = async () => {
    const n = Number(amt); if (!(n > 0)) return setAErr("Enter an amount above 0.");
    if (adj) { if (dir === "out" && n > adj.stock) return setAErr(`Only ${adj.stock} ${adj.unit} in stock.`); await adjustStock(adj, dir === "in" ? n : -n, reason); }
    setAdj(null); setAmt(""); setAErr("");
  };
  const create = async () => {
    if (!add) return; const e: Record<string, string> = {};
    if (add.name.trim().length < 2) e.name = "Enter the item name."; else if (inventory.some((i) => i.name.toLowerCase() === add.name.trim().toLowerCase())) e.name = "This item exists.";
    if (!add.unit.trim()) e.unit = "Enter a unit (kg, L…)."; if (!(Number(add.stock) >= 0) || add.stock === "") e.stock = "Enter the current stock."; if (!(Number(add.reorder) >= 0) || add.reorder === "") e.reorder = "Enter a reorder level.";
    setErrs(e); if (Object.keys(e).length) return;
    if (await save("inventory", { id: newId(), branchId: mb.branchId, name: add.name.trim(), unit: add.unit.trim(), stock: Number(add.stock), reorder: Number(add.reorder) })) { toast(`${add.name.trim()} added`); setAdd(null); }
  };
  const cols: Column<InvItem>[] = [
    { key: "n", header: "Item", sort: (i) => i.name, cell: (i) => <b>{i.name}</b> }, { key: "s", header: "In stock", align: "right", sort: (i) => i.stock, cell: (i) => `${i.stock} ${i.unit}` },
    { key: "r", header: "Reorder at", align: "right", cell: (i) => `${i.reorder} ${i.unit}` }, { key: "st", header: "Status", cell: (i) => <StatusBadge status={isLow(i) ? "LOW" : "OK"} /> },
    { key: "a", header: "", align: "right", cell: (i) => <Button onClick={() => { setAdj(i); setDir("in"); setReason(REASONS_IN[0]!); setAmt(""); setAErr(""); }}>Adjust stock</Button> },
  ];
  return (
    <FeatureGate feature="inventory" name="Inventory">
      <PageHeader title="Inventory" description={lowCount ? `${lowCount} item${lowCount > 1 ? "s are" : " is"} at or below the reorder level.` : "All items are above their reorder level."}
        actions={<><SearchField value={q} onChange={setQ} placeholder="Search items" /><Button variant="primary" onClick={() => { setErrs({}); setAdd({ name: "", unit: "kg", stock: "", reorder: "" }); }}><Plus size={16} aria-hidden />Add item</Button></>} />
      <MenuBranchPicker m={mb} /><div className="mb-4"><CheckField label="Show low stock only" checked={low} onChange={setLow} /></div>
      <DataTable rows={rows} columns={cols} rowKey={(i) => i.id} emptyText="No items match." />
      <Dialog open={!!adj} onClose={() => setAdj(null)} title={adj ? `Adjust ${adj.name}` : ""} footer={<><Button onClick={() => setAdj(null)}>Cancel</Button><Button variant="primary" onClick={doAdjust}>Save adjustment</Button></>}>
        {adj && <><p className="text-ink-2">Current stock: <b className="text-ink">{adj.stock} {adj.unit}</b></p>
          <SelectField label="Type" value={dir} onChange={(e) => { const v = e.target.value as "in" | "out"; setDir(v); setReason((v === "in" ? REASONS_IN : REASONS_OUT)[0]!); }} options={[{ value: "in", label: "Add stock" }, { value: "out", label: "Remove stock" }]} />
          <TextField label={`Amount (${adj.unit})`} type="number" value={amt} onChange={(e) => setAmt(e.target.value)} error={aErr} />
          <SelectField label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} options={dir === "in" ? REASONS_IN : REASONS_OUT} /></>}
      </Dialog>
      <Dialog open={!!add} onClose={() => setAdd(null)} title="Add inventory item" footer={<><Button onClick={() => setAdd(null)}>Cancel</Button><Button variant="primary" onClick={create}>Add item</Button></>}>
        {add && <><TextField label="Item name" value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} error={errs.name} /><div className="grid grid-cols-3 gap-3">
          <TextField label="Unit" value={add.unit} onChange={(e) => setAdd({ ...add, unit: e.target.value })} error={errs.unit} /><TextField label="Stock" type="number" value={add.stock} onChange={(e) => setAdd({ ...add, stock: e.target.value })} error={errs.stock} /><TextField label="Reorder at" type="number" value={add.reorder} onChange={(e) => setAdd({ ...add, reorder: e.target.value })} error={errs.reorder} /></div></>}
      </Dialog>
    </FeatureGate>
  );
}
