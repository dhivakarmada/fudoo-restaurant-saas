import { Check, Clock, CookingPot, RotateCcw, Truck, X, type LucideIcon } from "lucide-react";
import { cn } from "./cn";

type Tone = "ok" | "warn" | "bad" | "info";
const tones: Record<Tone, string> = { ok: "bg-ok-bg text-ok", warn: "bg-warn-bg text-warn", bad: "bg-bad-bg text-bad", info: "bg-info-bg text-info" };

export function Badge({ tone, icon: Icon, children }: { tone: Tone; icon?: LucideIcon; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex h-[22px] items-center gap-1 whitespace-nowrap rounded-full px-2 text-xs font-semibold", tones[tone])}>
      {Icon && <Icon size={12} aria-hidden />}{children}
    </span>
  );
}
/** Status is always label + icon + colour, never colour alone. */
const map: Record<string, [Tone, LucideIcon, string]> = {
  NEW: ["warn", Clock, "New"], PREPARING: ["info", CookingPot, "Preparing"], READY: ["ok", Check, "Ready"],
  PENDING_CONFIRMATION: ["warn", Clock, "New"], CONFIRMED: ["info", Check, "Confirmed"], PARTIALLY_READY: ["info", CookingPot, "Partially ready"],
  OUT_FOR_DELIVERY: ["info", Truck, "Out for delivery"], COMPLETED: ["ok", Check, "Completed"], CANCELLED: ["bad", X, "Cancelled"], REJECTED: ["bad", X, "Rejected"],
  PAID: ["ok", Check, "Paid"], UNPAID: ["warn", Clock, "Unpaid"], REFUNDED: ["info", RotateCcw, "Refunded"], PENDING: ["warn", Clock, "Pending"], FAILED: ["bad", X, "Failed"], PARTIALLY_REFUNDED: ["info", RotateCcw, "Part refunded"], AWAITING_PAYMENT: ["warn", Clock, "Awaiting payment"],
  FREE: ["ok", Check, "Free"], OCCUPIED: ["info", Clock, "Occupied"], BILL_REQUESTED: ["warn", Clock, "Bill requested"],
  ACTIVE: ["ok", Check, "Active"], TRIAL: ["info", Clock, "Trial"], SUSPENDED: ["warn", X, "Suspended"], EXPIRED: ["bad", Clock, "Expired"], INACTIVE: ["bad", X, "Inactive"], LOW: ["warn", Clock, "Low stock"], OK: ["ok", Check, "In stock"],
};
export function StatusBadge({ status }: { status: string }) {
  const m = map[status]; if (!m) return <Badge tone="info">{status}</Badge>;
  return <Badge tone={m[0]} icon={m[1]}>{m[2]}</Badge>;
}
