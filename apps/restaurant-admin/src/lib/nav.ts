import { BarChart3, BellRing, BookOpen, ChefHat, CreditCard, Landmark, LifeBuoy, Palette, ShieldCheck, FolderClosed, Layers, LayoutDashboard, LayoutGrid, Package, Receipt, ReceiptText, Send, SlidersHorizontal, Store, Users, type LucideIcon } from "lucide-react";
import type { PlanFeatures } from "@repo/types";

export interface NavItem { label: string; href: string; icon: LucideIcon; ownerOnly?: boolean; feature?: keyof PlanFeatures }
export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  { label: "Overview", items: [{ label: "Dashboard", href: "/dashboard", icon: LayoutDashboard }] },
  { label: "Operations", items: [{ label: "Orders", href: "/orders", icon: Receipt }, { label: "Kitchen", href: "/kitchen", icon: ChefHat }, { label: "Dispatch", href: "/dispatch", icon: Send }, { label: "Tables", href: "/tables", icon: LayoutGrid }, { label: "Requests", href: "/requests", icon: BellRing }, { label: "Billing", href: "/billing", icon: ReceiptText }] },
  { label: "Catalogue", items: [{ label: "Menu", href: "/menu", icon: BookOpen }, { label: "Categories", href: "/categories", icon: FolderClosed }, { label: "Modifiers", href: "/modifiers", icon: Layers }] },
  { label: "Management", items: [{ label: "Customers", href: "/customers", icon: Users }, { label: "Staff", href: "/staff", icon: Users }, { label: "Inventory", href: "/inventory", icon: Package, feature: "inventory" }, { label: "Reports", href: "/reports", icon: BarChart3 }] },
  { label: "Configuration", items: [{ label: "Branches", href: "/branches", icon: Store, ownerOnly: true }, { label: "Ordering page", href: "/storefront", icon: Palette, ownerOnly: true }, { label: "Payments", href: "/payments", icon: Landmark }, { label: "Settings", href: "/settings", icon: SlidersHorizontal, ownerOnly: true }, { label: "Subscription", href: "/subscription", icon: CreditCard, ownerOnly: true }, { label: "Support", href: "/support", icon: LifeBuoy, ownerOnly: true }, { label: "Security", href: "/security", icon: ShieldCheck }] },
];
/** Convenience filtering only. The API enforces role, branch and plan rules on every request. */
export function visibleNav(role: string) { return NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => !i.ownerOnly || role === "OWNER") })).filter((g) => g.items.length); }
