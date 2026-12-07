import { Wifi, WifiOff } from "lucide-react";
import { cn } from "./cn";
export function ConnectionStatus({ connected }: { connected: boolean }) {
  return (
    <span role="status" className={cn("inline-flex items-center gap-1.5 text-[13px] font-semibold", connected ? "text-ok" : "text-bad")}>
      {connected ? <Wifi size={16} aria-hidden /> : <WifiOff size={16} aria-hidden />}{connected ? "Live" : "Reconnecting…"}
    </span>
  );
}
