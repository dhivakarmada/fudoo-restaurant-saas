"use client";
import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { Button, CheckField, DataTable, Dialog, PageHeader, SearchField, SelectField, StatusBadge, Switch, TextField, type Column } from "@repo/ui";
import { APP_URLS, api, formatDuration } from "@repo/live";
import { ROLE_LABEL, ROLE_PERMS, parseTables, useStore, type Staff, type StaffRole } from "@/lib/store";
import { toast } from "@/lib/toast";
import { useAdmin } from "@/components/shell/admin-context";

interface Draft { id?: string; name: string; email: string; role: StaffRole; branchIds: string[]; tables: string }
export default function StaffPage() {
  const staff = useStore((s) => s.staff) ?? [], branches = useStore((s) => s.branches) ?? [], tenant = useStore((s) => s.tenant), saveStaff = useStore((s) => s.saveStaff), toggleStaff = useStore((s) => s.toggleStaff), setDuty = useStore((s) => s.setDuty), { isOwner } = useAdmin();
  const [q, setQ] = useState(""), [role, setRole] = useState("ALL"), [d, setD] = useState<Draft | null>(null), [errs, setErrs] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false), [pw, setPw] = useState<{ email: string; pw: string } | null>(null);
  const [code, setCode] = useState<{ name: string; email: string; code: string; exp: number } | null>(null);
  const issueCode = async (s: Staff) => { const r = await api<{ code: string; expiresAt: number; email: string }>("/api/admin/staff/reset-code", { id: s.id }); if (r.ok) setCode({ name: s.name, email: r.data.email, code: r.data.code, exp: r.data.expiresAt }); else toast(r.message, "bad"); };
  const roles: StaffRole[] = isOwner ? ["BRANCH_MANAGER", "CHEF", "COUNTER", "WAITER"] : ["CHEF", "COUNTER", "WAITER"];
  const bn = (id: string) => branches.find((b) => b.id === id)?.name ?? "";
  const rows = useMemo(() => staff.filter((s) => (role === "ALL" || s.role === role) && `${s.name} ${s.email}`.toLowerCase().includes(q.toLowerCase())), [staff, q, role]);
  const open = (s?: Staff) => { setErrs({}); setD(s ? { id: s.id, name: s.name, email: s.email, role: s.role, branchIds: s.branchIds, tables: s.tables.join(", ") } : { name: "", email: "", role: "WAITER", branchIds: branches.length === 1 ? [branches[0]!.id] : [], tables: "" }); };
  const submit = async () => {
    if (!d) return; const e: Record<string, string> = {};
    if (d.name.trim().length < 2) e.name = "Enter the full name."; if (!/^\S+@\S+\.\S+$/.test(d.email)) e.email = "Enter a valid email."; if (d.role !== "OWNER" && d.branchIds.length === 0) e.branches = "Choose at least one branch.";
    setErrs(e); if (Object.keys(e).length) return;
    setBusy(true); const r = await saveStaff({ id: d.id, name: d.name.trim(), email: d.email.trim(), role: d.role, branchIds: d.branchIds, tables: parseTables(d.tables) } as Parameters<typeof saveStaff>[0]); setBusy(false);
    if (r.ok) { if (r.tempPassword) setPw({ email: d.email, pw: r.tempPassword }); else toast("Staff updated"); setD(null); }
  };
  const cols: Column<Staff>[] = [
    { key: "n", header: "Name", sort: (s) => s.name, cell: (s) => <div><b>{s.name}</b><p className="text-xs text-ink-2">{s.email}</p></div> }, { key: "r", header: "Role", sort: (s) => s.role, cell: (s) => ROLE_LABEL[s.role] },
    { key: "b", header: "Branches", cell: (s) => (s.role === "OWNER" ? "All" : s.branchIds.map(bn).join(", ")) }, { key: "t", header: "Tables", cell: (s) => (s.role === "WAITER" ? s.tables.join(", ") || "None" : "—") },
    { key: "s", header: "Status", cell: (s) => <StatusBadge status={s.active ? "ACTIVE" : "INACTIVE"} /> },
    { key: "d", header: "Shift today", cell: (s) => (s.role === "OWNER" ? "—" : <div><span className={s.onDuty ? "font-semibold text-ok" : "text-muted"}>{s.onDuty ? "On duty" : "Off duty"}</span><p className="text-xs text-ink-2">{formatDuration(s.workedMs)} worked</p></div>) },
    { key: "ds", header: "", cell: (s) => (s.role === "OWNER" || !s.active ? null : <Button onClick={() => void setDuty(s.id, !s.onDuty)}>{s.onDuty ? "End shift" : "Start shift"}</Button>) },
    { key: "rc", header: "", cell: (s) => (s.role === "OWNER" ? null : <Button onClick={() => void issueCode(s)}>Reset code</Button>) },
    { key: "a", header: "Active", cell: (s) => (s.role === "OWNER" ? null : <Switch checked={s.active} label={`${s.name} active`} onChange={(v) => void toggleStaff(s.id, v)} />) },
    { key: "e", header: "", align: "right", cell: (s) => (s.role === "OWNER" ? null : <Button onClick={() => open(s)}>Edit</Button>) },
  ];
  return (
    <>
      <PageHeader title="Staff" description={tenant ? `${staff.length} of ${tenant.plan.staff >= 999 ? "unlimited" : tenant.plan.staff} accounts on your ${tenant.plan.name} plan. Each person signs in with their own login.` : ""}
        actions={<><SearchField value={q} onChange={setQ} placeholder="Search staff" /><div className="w-44"><SelectField label="" aria-label="Role" value={role} onChange={(e) => setRole(e.target.value)} options={[{ value: "ALL", label: "All roles" }, ...(["OWNER", ...roles] as StaffRole[]).map((r) => ({ value: r, label: ROLE_LABEL[r] }))]} /></div><Button variant="primary" onClick={() => open()}><Plus size={16} aria-hidden />Add staff</Button></>} />
      <DataTable rows={rows} columns={cols} rowKey={(s) => s.id} />
      <Dialog open={!!d} onClose={() => setD(null)} title={d?.id ? "Edit staff" : "Add staff"} footer={<><Button onClick={() => setD(null)}>Cancel</Button><Button variant="primary" disabled={busy} onClick={submit}>{busy ? "Saving…" : d?.id ? "Save changes" : "Create login"}</Button></>}>
        {d && <>
          <TextField label="Full name" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} error={errs.name} /><TextField label="Email (their login)" type="email" value={d.email} onChange={(e) => setD({ ...d, email: e.target.value })} error={errs.email} />
          <SelectField label="Role" value={d.role} onChange={(e) => setD({ ...d, role: e.target.value as StaffRole })} options={roles.map((r) => ({ value: r, label: ROLE_LABEL[r] }))} hint={`Can use: ${ROLE_PERMS[d.role]}`} />
          <div><p className="mb-1 text-[13px] font-medium">Branches</p><div className="space-y-2">{branches.map((b) => <CheckField key={b.id} label={b.name} checked={d.branchIds.includes(b.id)} onChange={(v) => setD({ ...d, branchIds: v ? [...d.branchIds, b.id] : d.branchIds.filter((x) => x !== b.id) })} />)}</div>{errs.branches && <p className="mt-1 text-xs text-bad">{errs.branches}</p>}</div>
          {d.role === "WAITER" && <TextField label="Assigned tables" optional value={d.tables} onChange={(e) => setD({ ...d, tables: e.target.value })} placeholder="e.g. 1-6, 9" hint="The waiter only gets alerts for these tables." />}
        </>}
      </Dialog>
      <Dialog open={!!code} onClose={() => setCode(null)} title="One-time reset code" footer={<Button variant="primary" onClick={() => setCode(null)}>Done</Button>}>{code && <><p>Give this code to <b>{code.name}</b> ({code.email}). They enter it on the sign-in help page ({APP_URLS.website}/forgot) to choose a new password.</p><p className="rounded-card bg-surface-2 py-4 text-center font-mono text-4xl font-bold tracking-[0.3em]">{code.code}</p><p className="text-xs text-ink-2">Works once and expires at {new Date(code.exp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false })} (15 minutes). Issuing a new code cancels this one.</p></>}</Dialog>
      <Dialog open={!!pw} onClose={() => setPw(null)} title="Login created" footer={<Button variant="primary" onClick={() => setPw(null)}>Done</Button>}>
        {pw && <><p>Give these details to your team member. The password is shown only once, and they’ll be asked to choose their own at first sign-in at <b>{APP_URLS.website}/login</b>.</p><dl className="rounded-card bg-surface-2 p-3"><dt className="text-xs text-ink-2">Email</dt><dd className="font-semibold">{pw.email}</dd><dt className="mt-2 text-xs text-ink-2">Temporary password</dt><dd className="font-mono text-lg font-semibold">{pw.pw}</dd></dl></>}
      </Dialog>
    </>
  );
}
