"use client";
import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { Button, CheckField, DataTable, Dialog, EmptyState, PageHeader, SearchField, SelectField, Switch, TextAreaField, TextField, cn, type Column } from "@repo/ui";
import { newId, useStore, type Food, type Product } from "@/lib/store";
import { money } from "@/lib/format";
import { toast } from "@/lib/toast";
import { ImagePicker } from "@/components/image-picker";
import { CopyMenuButton, MenuBranchPicker, useMenuBranch } from "@/components/shell/menu-branch";

interface Draft { id?: string; branchId: string; name: string; description: string; categoryId: string; price: string; tax: string; food: Food; prep: string; stationId: string; groups: string[]; available: boolean; active: boolean; popular: boolean; imageUrl: string }
const FOOD: Record<Food, string> = { VEG: "Veg", NON_VEG: "Non-veg", EGG: "Egg" };
export default function MenuPage() {
  const allProducts = useStore((s) => s.products) ?? [], allCategories = useStore((s) => s.categories) ?? [], groups = useStore((s) => s.groups) ?? [], allStations = useStore((s) => s.stations) ?? [], save = useStore((s) => s.save), tenant = useStore((s) => s.tenant);
  const mb = useMenuBranch(), products = allProducts.filter((p) => p.branchId === mb.branchId), categories = allCategories.filter((c) => c.branchId === mb.branchId), stations = allStations.filter((s) => s.branchId === mb.branchId);
  const [cat, setCat] = useState("all"), [q, setQ] = useState(""), [draft, setDraft] = useState<Draft | null>(null), [errs, setErrs] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false);
  const rows = useMemo(() => products.filter((p) => (cat === "all" || p.categoryId === cat) && p.name.toLowerCase().includes(q.toLowerCase())), [products, cat, q]);
  const blank = (): Draft => ({ branchId: mb.branchId, name: "", description: "", categoryId: categories[0]?.id ?? "", price: "", tax: "5", food: "VEG", prep: "15", stationId: stations[0]?.id ?? "", groups: [], available: true, active: true, popular: false, imageUrl: "" });
  const edit = (p: Product): Draft => ({ ...p, price: String(p.price), tax: String(p.tax), prep: String(p.prep) });
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));
  const submit = async () => {
    if (!draft) return; const e: Record<string, string> = {}, price = Number(draft.price), prep = Number(draft.prep);
    if (draft.name.trim().length < 2) e.name = "Enter the dish name."; else if (products.some((p) => p.id !== draft.id && p.name.toLowerCase() === draft.name.trim().toLowerCase())) e.name = "A dish with this name exists.";
    if (!draft.categoryId) e.categoryId = "Choose a category (add one under Categories first)."; if (!(price > 0)) e.price = "Enter a price above 0."; if (!Number.isFinite(prep) || prep < 1 || prep > 120) e.prep = "Enter 1–120 minutes.";
    setErrs(e); if (Object.keys(e).length) return;
    setBusy(true); const ok = await save("products", { ...draft, id: draft.id ?? newId(), name: draft.name.trim(), description: draft.description.trim(), price, prep, tax: Number(draft.tax) }); setBusy(false);
    if (ok) { toast(draft.id ? "Dish updated" : "Dish added"); setDraft(null); }
  };
  const cols: Column<Product>[] = [
    { key: "n", header: "Dish", sort: (p) => p.name, cell: (p) => <div className="flex items-center gap-3">{p.imageUrl ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={p.imageUrl} alt="" className="h-10 w-10 flex-none rounded-field object-cover" /> : <span className="grid h-10 w-10 flex-none place-items-center rounded-field bg-accent-soft font-semibold text-accent" aria-hidden>{p.name[0]}</span>}<div className="min-w-0"><b className="block truncate">{p.name}</b><p className="text-xs text-ink-2">{FOOD[p.food]}{p.popular && " · Popular"}{!p.active && " · Hidden"}</p></div></div> },
    { key: "c", header: "Category", cell: (p) => categories.find((c) => c.id === p.categoryId)?.name ?? "—" }, { key: "p", header: "Price", align: "right", sort: (p) => p.price, cell: (p) => money(p.price) }, { key: "t", header: "Prep time", sort: (p) => p.prep, cell: (p) => `${p.prep} min` },
    { key: "a", header: "Available", cell: (p) => <div className="flex items-center gap-2"><Switch checked={p.available} label={`${p.name} available`} onChange={async (v) => { if (await save("products", { ...p, available: v })) toast(`${p.name} ${v ? "available" : "marked sold out"}`); }} /><span className="text-xs text-ink-2">{p.available ? "Available" : "Sold out"}</span></div> },
    { key: "e", header: "", align: "right", cell: (p) => <Button onClick={() => { setErrs({}); setDraft(edit(p)); }}>Edit</Button> },
  ];
  return (
    <>
      <PageHeader title="Menu" description={tenant ? `${tenant.usage.products} of ${tenant.plan.products >= 999 ? "unlimited" : tenant.plan.products} dishes on your ${tenant.plan.name} plan · ${mb.name}.` : ""} actions={<><CopyMenuButton toBranch={mb.branchId} /><SearchField value={q} onChange={setQ} placeholder="Search dishes" /><Button variant="primary" onClick={() => { setErrs({}); setDraft(blank()); }}><Plus size={16} aria-hidden />Add product</Button></>} />
      <MenuBranchPicker m={mb} /><div className="mb-4 flex gap-2 overflow-x-auto">{[{ id: "all", name: "All items" }, ...categories].map((c) => <button key={c.id} onClick={() => setCat(c.id)} aria-pressed={cat === c.id} className={cn("whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[13px] font-semibold", cat === c.id ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:bg-surface-2")}>{c.name}</button>)}</div>
      {products.length === 0 ? <EmptyState title="No products yet" text={categories.length ? "Add your first dish, with a photo, to start taking orders." : "Create a category first (Categories), then add your first dish."}><Button variant="primary" onClick={() => { setErrs({}); setDraft(blank()); }}><Plus size={16} aria-hidden />Add product</Button></EmptyState> : <DataTable rows={rows} columns={cols} rowKey={(p) => p.id} pageSize={10} emptyText="No dishes match. Try another category or search." />}
      <Dialog open={!!draft} onClose={() => setDraft(null)} title={draft?.id ? "Edit product" : "Add product"} footer={<><Button onClick={() => setDraft(null)}>Cancel</Button><Button variant="primary" disabled={busy} onClick={submit}>{busy ? "Saving…" : "Save product"}</Button></>}>
        {draft && <>
          <h3 className="text-[13px] font-semibold text-ink-2">Basic information</h3>
          <ImagePicker label="Dish photo" value={draft.imageUrl} onChange={(u) => set("imageUrl", u)} />
          <TextField label="Product name" value={draft.name} onChange={(e) => set("name", e.target.value)} error={errs.name} />
          <TextAreaField label="Description" optional value={draft.description} onChange={(e) => set("description", e.target.value)} />
          <div className="grid grid-cols-2 gap-3"><SelectField label="Category" value={draft.categoryId} onChange={(e) => set("categoryId", e.target.value)} error={errs.categoryId} options={categories.length ? categories.map((c) => ({ value: c.id, label: c.name })) : [{ value: "", label: "No categories" }]} /><SelectField label="Food type" value={draft.food} onChange={(e) => set("food", e.target.value as Food)} options={[{ value: "VEG", label: "Veg" }, { value: "NON_VEG", label: "Non-veg" }, { value: "EGG", label: "Egg" }]} /></div>
          <h3 className="pt-2 text-[13px] font-semibold text-ink-2">Pricing</h3>
          <div className="grid grid-cols-2 gap-3"><TextField label="Base price (₹)" type="number" value={draft.price} onChange={(e) => set("price", e.target.value)} error={errs.price} /><SelectField label="Tax" value={draft.tax} onChange={(e) => set("tax", e.target.value)} options={[{ value: "0", label: "No tax" }, { value: "5", label: "GST 5%" }, { value: "12", label: "GST 12%" }, { value: "18", label: "GST 18%" }]} /></div>
          <h3 className="pt-2 text-[13px] font-semibold text-ink-2">Customisation</h3>
          {groups.length === 0 ? <p className="text-ink-2">No modifier groups yet. Add some under Modifiers.</p> : groups.map((g) => <CheckField key={g.id} label={`${g.name}${g.required ? " (required)" : ""}`} checked={draft.groups.includes(g.id)} onChange={(v) => set("groups", v ? [...draft.groups, g.id] : draft.groups.filter((x) => x !== g.id))} />)}
          <h3 className="pt-2 text-[13px] font-semibold text-ink-2">Operations</h3>
          <div className="grid grid-cols-2 gap-3"><SelectField label="Kitchen station" value={draft.stationId} onChange={(e) => set("stationId", e.target.value)} options={stations.map((s) => ({ value: s.id, label: s.name }))} /><TextField label="Prep time (min)" type="number" value={draft.prep} onChange={(e) => set("prep", e.target.value)} error={errs.prep} /></div>
          <div className="flex items-center justify-between"><span>Available to order</span><Switch checked={draft.available} label="Available" onChange={(v) => set("available", v)} /></div>
          <div className="flex items-center justify-between"><span>Show on menu</span><Switch checked={draft.active} label="Show on menu" onChange={(v) => set("active", v)} /></div>
          <div className="flex items-center justify-between"><span>Feature in “Popular”</span><Switch checked={draft.popular} label="Popular" onChange={(v) => set("popular", v)} /></div>
        </>}
      </Dialog>
    </>
  );
}
