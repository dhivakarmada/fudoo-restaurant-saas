import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export interface CartLine { key: string; productId: string; name: string; unit: number; qty: number; modifierIds: string[]; mods: string[]; note: string; imageUrl: string }
interface CartState {
  scope: string; lines: CartLine[]; takeaway: { id: string; k: string; slug: string }[];
  ensureScope: (scope: string) => void; add: (l: Omit<CartLine, "key">) => void; setQty: (key: string, qty: number) => void; clear: () => void; remember: (o: { id: string; k: string; slug: string }) => void;
}
const keyOf = (l: Omit<CartLine, "key">) => `${l.productId}|${[...l.modifierIds].sort().join(",")}|${l.note.trim()}`;
/** Persisted locally so an unsent cart survives refreshes and network drops. Orders are only ever created server-side.
 *  The cart is scoped to one restaurant so items never leak between restaurants. */
export const useCart = create<CartState>()(persist((set) => ({
  scope: "", lines: [], takeaway: [],
  ensureScope: (scope) => set((s) => (s.scope === scope ? s : { scope, lines: [] })),
  add: (l) => set((s) => { const key = keyOf(l), ex = s.lines.find((x) => x.key === key); return { lines: ex ? s.lines.map((x) => (x.key === key ? { ...x, qty: Math.min(20, x.qty + l.qty) } : x)) : [...s.lines, { ...l, key }] }; }),
  setQty: (key, qty) => set((s) => ({ lines: qty <= 0 ? s.lines.filter((x) => x.key !== key) : s.lines.map((x) => (x.key === key ? { ...x, qty: Math.min(20, qty) } : x)) })),
  clear: () => set({ lines: [] }),
  remember: (o) => set((s) => ({ takeaway: [o, ...s.takeaway.filter((x) => x.id !== o.id)].slice(0, 20) })),
}), { name: "fudoo-cart-v3", storage: createJSONStorage(() => localStorage), skipHydration: true }));
