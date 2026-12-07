import { create } from "zustand";
interface T { id: number; msg: string; tone: "ok" | "bad" }
export const useToast = create<{ items: T[]; push: (msg: string, tone?: T["tone"]) => void }>((set) => ({
  items: [],
  push: (msg, tone = "ok") => {
    const id = Date.now() + Math.random();
    set((s) => ({ items: [...s.items, { id, msg, tone }] }));
    setTimeout(() => set((s) => ({ items: s.items.filter((i) => i.id !== id) })), 3200);
  },
}));
export const toast = (msg: string, tone?: "ok" | "bad") => useToast.getState().push(msg, tone);
