"use client";
import { GatewayForm, type GatewayCfg } from "@repo/live";
import { PageHeader } from "@repo/ui";
import { useStore } from "@/lib/store";
import { toast } from "@/lib/toast";
import { api } from "@repo/live";

export default function GatewayPage() {
  const { gateway, post } = useStore();
  return (
    <>
      <PageHeader title="Payment gateway" description="The account that receives subscription payments when someone buys a plan on your website. Restaurants connect their own gateways separately, and their money never touches this account." />
      <GatewayForm cfg={gateway} enableLabel="Accept subscription payments on the website" enableHint="When off, visitors can still start a free trial but the Buy button is disabled."
        notice="Keys are encrypted on the server and never shown again after you save. Only platform admins can change them. Start in Test mode, make a test purchase end to end, then switch to Live."
        onSave={async (b) => { const r = await post("gateway", b, "Payment gateway saved"); return r ? { cfg: r.gateway as GatewayCfg } : { error: "Couldn’t save. See the message above." }; }}
        onTest={async () => { const r = await api<{ ok: boolean; message: string }>("/api/platform/admin/gateway/test", {}); if (!r.ok) toast(r.message, "bad"); return r.ok ? r.data : { ok: false, message: r.message }; }} />
    </>
  );
}
