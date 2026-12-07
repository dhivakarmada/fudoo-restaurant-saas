import { BarChart3, BadgePercent, CreditCard, Landmark, LifeBuoy, Megaphone, ScrollText, SlidersHorizontal, Store, Tags, type LucideIcon } from "lucide-react";
export const NAV: { label: string; items: { label: string; href: string; icon: LucideIcon }[] }[] = [
  { label: "Platform", items: [{ label: "Overview", href: "/overview", icon: BarChart3 }] },
  { label: "Business", items: [{ label: "Restaurants", href: "/restaurants", icon: Store }, { label: "Plans", href: "/plans", icon: Tags }, { label: "Coupons", href: "/coupons", icon: BadgePercent }, { label: "Subscriptions", href: "/subscriptions", icon: CreditCard }, { label: "Payment gateway", href: "/gateway", icon: Landmark }] },
  { label: "Support", items: [{ label: "Support tickets", href: "/support", icon: LifeBuoy }, { label: "Announcements", href: "/announcements", icon: Megaphone }] },
  { label: "System", items: [{ label: "Audit logs", href: "/audit", icon: ScrollText }, { label: "Settings", href: "/settings", icon: SlidersHorizontal }] },
];
