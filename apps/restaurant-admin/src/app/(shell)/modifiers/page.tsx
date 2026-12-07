"use client";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button, Dialog, EmptyState, PageHeader, Switch, TextField } from "@repo/ui";
import { newId, useStore, type ModGroup } from "@/lib/store";
import { money } from "@/lib/format";
import { toast } from "@/lib/toast";

export default function ModifiersPage() {
  const groups = useStore((s) => s.groups) ?? [], products = useStore((s) => s.products) ?? [], save = useStore((s) => s.save);
  const [d, setD] = useState<ModGroup | null>(null), [errs, setErrs] = useState<Record<string, string>>({});
  const isEdit = !!d && groups.some((g) => g.id === d.id);
  const submit = async () => {
    if (!d) return; const e: Record<string, string> = {}, opts = d.options.filter((o) => o.name.trim());
    if (d.name.trim().length < 2) e.name = "Enter a group name.";
    if (opts.length === 0) e.options = "Add at least one option.";
    if (d.min > d.max) e.max = "Maximum must be at least the minimum.";
    if (d.required && d.min < 1) e.min = "Required groups need a minimum of 1.";
    if (opts.length && d.max > opts.length) e.max = `Only ${opts.length} option(s) available.`;
    setErrs(e); if (Object.keys(e).length) return;
    if (await save("groups", { ...d, name: d.name.trim(), options: opts.map((o) => ({ ...o, name: o.name.trim() })) })) { toast(isEdit ? "Group updated" : "Group added"); setD(null); }
  };
  const open = (g?: ModGroup) => { setErrs({}); setD(g ? structuredClone(g) : { id: newId(), name: "", required: false, min: 0, max: 1, options: [{ id: newId(), name: "", price: 0 }] }); };
  return (
    <>
      <PageHeader title="Modifiers" description="Reusable choices like spice level, size and add-ons." actions={<Button variant="primary" onClick={() => open()}><Plus size={16} aria-hidden />Add group</Button>} />
      {groups.length === 0 ? <EmptyState title="No modifier groups" text="Create a group, then attach it to dishes from Menu." /> :
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{groups.map((g) => (
          <section key={g.id} className="rounded-card border border-line bg-surface p-5">
            <div className="flex items-start justify-between"><div><h3 className="text-card font-semibold">{g.name}</h3><p className="text-xs text-ink-2">{g.required ? "Required" : "Optional"} · choose {g.min === g.max ? g.max : `${g.min}–${g.max}`} · used on {products.filter((p) => p.groups.includes(g.id)).length} dishes</p></div><Button onClick={() => open(g)}>Edit</Button></div>
            <ul className="mt-3">{g.options.map((o) => <li key={o.id} className="flex justify-between border-t border-line py-2 first:border-0">{o.name}<span className="text-ink-2">{o.price ? `+${money(o.price)}` : "Free"}</span></li>)}</ul>
          </section>))}</div>}
      <Dialog open={!!d} onClose={() => setD(null)} title={isEdit ? "Edit modifier group" : "Add modifier group"} footer={<><Button onClick={() => setD(null)}>Cancel</Button><Button variant="primary" onClick={submit}>Save group</Button></>}>
        {d && <>
          <TextField label="Group name" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} error={errs.name} placeholder="e.g. Spice level" />
          <div className="flex items-center justify-between"><span>Customer must choose</span><Switch checked={d.required} label="Required" onChange={(v) => setD({ ...d, required: v, min: v ? Math.max(1, d.min) : d.min })} /></div>
          <div className="grid grid-cols-2 gap-3"><TextField label="Minimum choices" type="number" min={0} value={d.min} onChange={(e) => setD({ ...d, min: Number(e.target.value) })} error={errs.min} /><TextField label="Maximum choices" type="number" min={1} value={d.max} onChange={(e) => setD({ ...d, max: Number(e.target.value) })} error={errs.max} /></div>
          <div><p className="mb-1 text-[13px] font-medium">Options</p>{d.options.map((o, i) => (
            <div key={o.id} className="mb-2 flex items-center gap-2"><input aria-label={`Option ${i + 1} name`} placeholder="Option name" value={o.name} onChange={(e) => setD({ ...d, options: d.options.map((x) => (x.id === o.id ? { ...x, name: e.target.value } : x)) })} className="h-9 flex-1 rounded-field border border-line bg-surface px-2.5" />
              <input aria-label={`Option ${i + 1} extra price`} type="number" min={0} placeholder="₹ extra" value={o.price} onChange={(e) => setD({ ...d, options: d.options.map((x) => (x.id === o.id ? { ...x, price: Number(e.target.value) } : x)) })} className="h-9 w-24 rounded-field border border-line bg-surface px-2.5" />
              <button aria-label={`Remove option ${i + 1}`} disabled={d.options.length === 1} onClick={() => setD({ ...d, options: d.options.filter((x) => x.id !== o.id) })} className="grid h-9 w-9 place-items-center rounded-field hover:bg-surface-2 disabled:opacity-30"><Trash2 size={16} /></button></div>))}
            {errs.options && <p className="text-xs text-bad">{errs.options}</p>}<Button onClick={() => setD({ ...d, options: [...d.options, { id: newId(), name: "", price: 0 }] })}><Plus size={14} aria-hidden />Add option</Button></div>
        </>}
      </Dialog>
    </>
  );
}
