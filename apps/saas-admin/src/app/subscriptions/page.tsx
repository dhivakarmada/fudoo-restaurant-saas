"use client";
import { useState } from "react";
import { Badge, DataTable, PageHeader, StatusBadge, StatusTabs, type Column } from "@repo/ui";
import { useStore, type Payment, type Restaurant } from "@/lib/store";
import { money } from "@/lib/format";

const PAY: Record<string, ["ok" | "bad" | "info" | "warn", string]> = { PAID: ["ok", "Paid"], FAILED: ["bad", "Failed"], REFUNDED: ["info", "Refunded"] };
export default function SubscriptionsPage() {
  const { restaurants, payments, plans } = useStore(), [tab, setTab] = useState("subs");
  const subCols: Column<Restaurant>[] = [
    { key: "n", header: "Restaurant", sort: (r) => r.name, cell: (r) => <b>{r.name}</b> }, { key: "p", header: "Plan", cell: (r) => plans.find((p) => p.id === r.planId)?.name ?? r.planId }, { key: "s", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
    { key: "m", header: "Monthly", align: "right", sort: (r) => r.mrr, cell: (r) => (r.status === "TRIAL" ? "Trial" : r.mrr ? money(r.mrr) : "—") }, { key: "t", header: "Trial ends / paid until", cell: (r) => r.trialEnds ?? r.periodEnds ?? "—" },
  ];
  const payCols: Column<Payment>[] = [
    { key: "i", header: "Transaction", cell: (p) => <div><b>{p.id}</b><p className="text-xs text-ink-2 capitalize">{p.provider}{p.provider === "simulator" ? " (test, no money)" : ""}</p></div> }, { key: "r", header: "Restaurant", cell: (p) => p.restaurant }, { key: "d", header: "Date", cell: (p) => p.date },
    { key: "a", header: "Amount", align: "right", sort: (p) => p.amount, cell: (p) => money(p.amount) }, { key: "s", header: "Status", cell: (p) => <Badge tone={(PAY[p.status] ?? ["warn", p.status])[0]}>{(PAY[p.status] ?? ["warn", p.status])[1]}</Badge> },
  ];
  const paid = payments.filter((p) => p.status === "PAID").reduce((s, p) => s + p.amount, 0);
  return (
    <>
      <PageHeader title="Subscriptions" description={`${plans.length} plans · ${money(paid)} collected from subscriptions. Restaurant food sales are tracked separately.`} />
      <StatusTabs value={tab} onChange={setTab} tabs={[{ id: "subs", label: "Subscriptions", count: restaurants.length }, { id: "pay", label: "Payments", count: payments.length }]} />
      {tab === "subs" ? <DataTable rows={restaurants} columns={subCols} rowKey={(r) => r.id} /> : <DataTable rows={payments} columns={payCols} rowKey={(p) => p.id} />}
    </>
  );
}
