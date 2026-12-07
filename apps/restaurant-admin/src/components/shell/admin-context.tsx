"use client";
import { createContext, useContext } from "react";
import type { SessionUser } from "@repo/types";
export const AdminCtx = createContext<{ user: SessionUser; logout: () => void } | null>(null);
export function useAdmin() { const v = useContext(AdminCtx); if (!v) throw new Error("useAdmin outside AdminCtx"); return { ...v, isOwner: v.user.role === "OWNER" }; }
