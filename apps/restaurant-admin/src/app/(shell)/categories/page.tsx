"use client";
import { useState } from "react";
import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import { Button, Dialog, EmptyState, PageHeader, StatusBadge, Switch, TextAreaField, TextField } from "@repo/ui";
import { newId, useStore, type Category } from "@/lib/store";
import { MenuBranchPicker, useMenuBranch } from "@/components/shell/menu-branch";
import { toast } from "@/lib/toast";

export default function CategoriesPage() {
  const allCats = useStore((s) => s.categories) ?? [], allProducts = useStore((s) => s.products) ?? [], save = useStore((s) => s.save), moveCategory = useStore((s) => s.moveCategory), mb = useMenuBranch(), categories = allCats.filter((c) => c.branchId === mb.branchId), products = allProducts.filter((p) => p.branchId === mb.branchId), saveCategory = (c: Category) => save("categories", { ...c, branchId: c.branchId || mb.branchId });
  const [draft, setDraft] = useState<Category | null>(null), [err, setErr] = useState("");
  const submit = async () => {
    if (!draft) return; const n = draft.name.trim();
    if (n.length < 2) return setErr("Enter a category name.");
    if (categories.some((c) => c.id !== draft.id && c.name.toLowerCase() === n.toLowerCase())) return setErr("This category already exists.");
    if (await saveCategory({ ...draft, name: n })) { toast(categories.some((c) => c.id === draft.id) ? "Category updated" : "Category added"); setDraft(null); setErr(""); }
  };
  return (
    <>
      <PageHeader title="Categories" description="Customers see categories in this order." actions={<Button variant="primary" onClick={() => { setErr(""); setDraft({ id: newId(), branchId: mb.branchId, name: "", description: "", active: true }); }}><Plus size={16} aria-hidden />Add category</Button>} />
      <MenuBranchPicker m={mb} />{categories.length === 0 ? <EmptyState title="No categories yet" text="Create categories like Starters or Beverages to organise your menu." /> :
        <div className="rounded-card border border-line bg-surface">{categories.map((c, i) => (
          <div key={c.id} className="flex items-center gap-3 border-t border-line px-4 py-3 first:border-0">
            <div className="flex flex-col"><button aria-label={`Move ${c.name} up`} disabled={i === 0} onClick={() => moveCategory(c.id, -1)} className="disabled:opacity-30"><ArrowUp size={14} /></button><button aria-label={`Move ${c.name} down`} disabled={i === categories.length - 1} onClick={() => moveCategory(c.id, 1)} className="disabled:opacity-30"><ArrowDown size={14} /></button></div>
            <div className="min-w-0 flex-1"><b>{c.name}</b><p className="truncate text-xs text-ink-2">{products.filter((p) => p.categoryId === c.id).length} dishes{c.description && ` · ${c.description}`}</p></div>
            <span className="hidden sm:block"><StatusBadge status={c.active ? "ACTIVE" : "INACTIVE"} /></span>
            <Switch checked={c.active} label={`${c.name} visible`} onChange={async (v) => { if (await saveCategory({ ...c, active: v })) toast(`${c.name} ${v ? "shown" : "hidden"}`); }} />
            <Button onClick={() => { setErr(""); setDraft(c); }}>Edit</Button>
          </div>))}</div>}
      <Dialog open={!!draft} onClose={() => setDraft(null)} title={draft && categories.some((c) => c.id === draft.id) ? "Edit category" : "Add category"} footer={<><Button onClick={() => setDraft(null)}>Cancel</Button><Button variant="primary" onClick={submit}>Save category</Button></>}>
        {draft && <><TextField label="Name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} error={err} /><TextAreaField label="Description" optional value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></>}
      </Dialog>
    </>
  );
}
