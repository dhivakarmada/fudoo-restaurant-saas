import type { DashboardData } from "@repo/types";
import { compact, money } from "@/lib/format";

const W = 640, H = 220, L = 44, B = 28, T = 10;

export function SalesChart({ sales }: { sales: DashboardData["sales"] }) {
  const pts = sales.points; if (pts.length < 2) return null;
  const mx = Math.max(...pts.map((p) => p.amount)) * 1.1;
  const x = (i: number) => L + (i * (W - L - 8)) / (pts.length - 1);
  const y = (v: number) => T + (H - T - B) * (1 - v / mx);
  const path = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.amount).toFixed(1)}`).join("");
  const step = pts.length > 9 ? 2 : 1;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`Sales by ${sales.granularity}`}>
      {[0, 0.5, 1].map((f) => (
        <g key={f}>
          <line x1={L} x2={W} y1={y(mx * f)} y2={y(mx * f)} stroke="var(--border)" />
          <text x={L - 8} y={y(mx * f) + 4} textAnchor="end" className="fill-muted text-xs">{compact(mx * f)}</text>
        </g>
      ))}
      {pts.map((p, i) => i % step === 0 && <text key={p.label} x={x(i)} y={H - 8} textAnchor="middle" className="fill-muted text-xs">{p.label}</text>)}
      <path d={path} fill="none" stroke="var(--accent)" strokeWidth={2.2} strokeLinejoin="round" />
      {pts.map((p, i) => (
        <circle key={p.label} cx={x(i)} cy={y(p.amount)} r={3.5} fill="var(--surface)" stroke="var(--accent)" strokeWidth={2}>
          <title>{`${p.label}: ${money(p.amount)}`}</title>
        </circle>
      ))}
    </svg>
  );
}

export function HoursChart({ hours }: { hours: DashboardData["peakHours"] }) {
  const mx = Math.max(...hours.map((h) => h.orders)), BH = 130;
  return (
    <svg viewBox="0 0 420 130" className="block h-auto w-full" role="img" aria-label="Orders by hour of day">
      {hours.map((h, i) => {
        const bh = ((BH - 26) * h.orders) / mx, bx = i * 35 + 4;
        return (
          <g key={h.label}>
            <rect x={bx} y={BH - 18 - bh} width={26} height={bh} rx={4} fill={h.orders === mx ? "var(--accent)" : "var(--accent-soft)"}>
              <title>{`${h.label}:00 — ${h.orders} orders`}</title>
            </rect>
            <text x={bx + 13} y={BH - 3} textAnchor="middle" className="fill-muted text-xs">{h.label}</text>
          </g>
        );
      })}
    </svg>
  );
}
