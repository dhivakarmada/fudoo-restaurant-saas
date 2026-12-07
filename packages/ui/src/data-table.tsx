"use client";
import { useMemo, useState, type ReactNode } from "react";
import { ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "./cn";

export interface Column<T> { key: string; header: string; cell: (r: T) => ReactNode; sort?: (r: T) => string | number; align?: "right" }

export function DataTable<T>({ rows, columns, rowKey, onRowClick, pageSize = 8, emptyText = "Nothing matches your filters." }: {
  rows: T[]; columns: Column<T>[]; rowKey: (r: T) => string; onRowClick?: (r: T) => void; pageSize?: number; emptyText?: string;
}) {
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const sorted = useMemo(() => {
    const f = columns.find((c) => c.key === sort?.key)?.sort;
    if (!sort || !f) return rows;
    return [...rows].sort((a, b) => { const x = f(a), y = f(b); return (x < y ? -1 : x > y ? 1 : 0) * sort.dir; });
  }, [rows, sort, columns]);
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const cur = Math.min(page, pages - 1);
  const slice = sorted.slice(cur * pageSize, cur * pageSize + pageSize);
  return (
    <div className="rounded-card border border-line bg-surface">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse">
          <thead>
            <tr className="text-left text-xs text-ink-2">
              {columns.map((c) => (
                <th key={c.key} className={cn("px-4 py-3 font-medium", c.align === "right" && "text-right")} aria-sort={sort?.key === c.key ? (sort.dir === 1 ? "ascending" : "descending") : undefined}>
                  {c.sort ? <button className="inline-flex items-center gap-1 hover:text-ink" onClick={() => setSort(sort?.key === c.key ? { key: c.key, dir: sort.dir === 1 ? -1 : 1 } : { key: c.key, dir: 1 })}>{c.header}<ArrowUpDown size={12} aria-hidden /></button> : c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {slice.map((r) => (
              <tr key={rowKey(r)} onClick={onRowClick && (() => onRowClick(r))} onKeyDown={onRowClick && ((e) => { if (e.key === "Enter") onRowClick(r); })} tabIndex={onRowClick ? 0 : undefined}
                className={cn("border-t border-line", onRowClick && "cursor-pointer hover:bg-surface-2")}>
                {columns.map((c) => <td key={c.key} className={cn("px-4 py-3", c.align === "right" && "text-right")}>{c.cell(r)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {slice.length === 0 && <p className="border-t border-line px-4 py-10 text-center text-ink-2">{emptyText}</p>}
      <div className="flex items-center justify-between border-t border-line px-4 py-2.5 text-xs text-ink-2">
        <span>{sorted.length === 0 ? "0 results" : `${cur * pageSize + 1}–${cur * pageSize + slice.length} of ${sorted.length}`}</span>
        <div className="flex gap-1">
          <button aria-label="Previous page" disabled={cur === 0} onClick={() => setPage(cur - 1)} className="grid h-7 w-7 place-items-center rounded-control border border-line disabled:opacity-40"><ChevronLeft size={14} /></button>
          <button aria-label="Next page" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)} className="grid h-7 w-7 place-items-center rounded-control border border-line disabled:opacity-40"><ChevronRight size={14} /></button>
        </div>
      </div>
    </div>
  );
}
