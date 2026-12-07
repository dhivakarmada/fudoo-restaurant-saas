"use client";
import Link from "next/link";
import { Lock } from "lucide-react";
import type { PlanFeatures } from "@repo/types";
import { Button } from "@repo/ui";
import { useStore } from "@/lib/store";
import { useAdmin } from "./admin-context";

export function FeatureGate({ feature, name, children }: { feature: keyof PlanFeatures; name: string; children: React.ReactNode }) {
  const tenant = useStore((s) => s.tenant), { isOwner } = useAdmin();
  if (tenant?.plan.features[feature]) return <>{children}</>;
  return (
    <div role="status" className="flex flex-col items-center gap-2 rounded-card border border-line bg-surface px-4 py-16 text-center">
      <Lock size={32} className="text-muted" aria-hidden /><h2 className="text-[17px] font-semibold">{name} isn’t included in the {tenant?.plan.name} plan</h2>
      <p className="max-w-sm text-ink-2">{isOwner ? "Upgrade your plan to unlock it." : "Ask the restaurant owner to upgrade the plan."}</p>
      {isOwner && <Link href="/subscription"><Button variant="primary">See plans</Button></Link>}
    </div>
  );
}
