export type OrderStatus = "NEW" | "PREPARING" | "READY";
export type PaymentStatus = "PAID" | "UNPAID" | "REFUNDED";
export type DateRange = "today" | "yesterday" | "last7" | "last30";

export interface Kpi { value: number; deltaPct?: number }
export interface DashboardData {
  empty: boolean;
  kpis: { revenue: Kpi; orders: Kpi; avgOrderValue: Kpi; activeTables: { active: number; total: number }; pendingOrders: number };
  sales: { granularity: "hour" | "day"; points: { label: string; amount: number }[] };
  peakHours: { label: string; orders: number }[];
  transactions: { orderNumber: string; context: string; items: string; method: string; amount: number; payment: PaymentStatus }[];
  liveOrders: { orderNumber: string; context: string; status: OrderStatus; minutesAgo: number }[];
  popularItems: { name: string; quantity: number }[];
  alerts: { severity: "danger" | "warning" | "info"; message: string; source: string }[];
  byBranch: { id: string; name: string; revenue: number; orders: number; avgOrderValue: number; activeTables: number; totalTables: number; pending: number }[];
}
export interface BranchOption { id: string; name: string }
/** Standard API envelope (ENGINEERING PROMPT §5.2). */
export type ApiResponse<T> =
  | { success: true; data: T; meta: { requestId: string } }
  | { success: false; error: { code: string; message: string; details: unknown[] }; meta: { requestId: string } };

/* ---------- live operations (kitchen / counter / waiter / customer) ---------- */
export type FullStatus = "PENDING_CONFIRMATION" | "CONFIRMED" | "PREPARING" | "PARTIALLY_READY" | "READY" | "OUT_FOR_DELIVERY" | "COMPLETED" | "CANCELLED" | "REJECTED";
export type ItemStatus = "PENDING" | "PREPARING" | "READY" | "DELIVERED";
export interface LiveItem { id: string; productId: string; name: string; qty: number; unitPrice: number; station: string; prep: number; modifierIds: string[]; mods: string[]; note?: string; status: ItemStatus }
export interface LiveOrder {
  id: string; phoneMasked?: string; sessionId?: string; waiterId?: string; pickedUpAt?: number | null; ownerKey?: string; branchId: string; history: { status: FullStatus; at: number; reason?: string }[]; assignedAt?: number; number: string; type: "DINE_IN" | "TAKEAWAY"; table?: number; where: string; customer: string; phone?: string; items: LiveItem[];
  subtotal: number; discount: number; tax: number; total: number; payment: "PAID" | "UNPAID"; paymentMethod: string; status: FullStatus; waiter?: string;
  createdAt: number; acceptedAt?: number; readyAt?: number; completedAt?: number; reason?: string;
}
export interface TableRequest { id: string; branchId: string; table: number; type: "CALL_WAITER" | "BILL" | "ASSIST"; status: "OPEN" | "ACKNOWLEDGED" | "RESOLVED"; createdAt: number; assignedTo: string | null; assignedName: string | null; ackAt: number | null; escalated: boolean }
export interface WaiterInfo { id: string; name: string; tables: number[]; branchIds: string[]; onDuty: boolean; since: number | null; load: number }
export type NotifKind = "ORDER_NEW" | "READY" | "ASSIGNED" | "REQUEST" | "REQUEST_INFO" | "BILL_REQUEST" | "ESCALATION";
export interface AppNotification { id: string; kind: NotifKind; title: string; body: string; at: number; orderId?: string; requestId?: string; auto?: boolean }
export interface OpenSession { id: string; branchId: string; table: number; openedAt: number; orders: number; total: number; pending: number; billId: string | null; billNumber: string | null }
export interface DutyInfo { onDuty: boolean; since: number | null; workedMs: number }
export interface LiveSnapshot { orders: LiveOrder[]; requests: TableRequest[]; waiters: WaiterInfo[]; sessions: OpenSession[]; notifications: AppNotification[]; me: DutyInfo; tenant: { name: string; slug: string; status: string; stations: string[]; autoAssign: boolean }; serverNow: number }
export interface BillOrder { number: string; status: string; items: { name: string; qty: number; unitPrice: number; mods: string[]; amount: number }[]; subtotal: number; discount: number; tax: number }
export interface Bill { id: string; number: string; branchId: string; table: number | null; sessionId?: string; orderId?: string; createdAt: number; createdBy: string; status: "OPEN" | "PAID"; payments: { id: string; method: string; amount: number; reference: string; at: number; by: string }[]; paid: number; paidAt?: number; orders: BillOrder[]; subtotal: number; discount: number; tax: number; taxByRate: { rate: number; amount: number }[]; serviceChargePct: number; serviceCharge: number; roundOff: number; total: number; currency: string; pending: { number: string; status: string }[] }
export interface PublicTable { table: number; branchId: string; branch: string; sessionId: string | null; orders: LiveOrder[]; requests: { id: string; type: TableRequest["type"]; status: TableRequest["status"]; assignedName: string | null; createdAt: number }[]; bill: { subtotal: number; discount: number; tax: number; serviceCharge: number; serviceChargePct: number; roundOff: number; total: number; pending: number } | null }
export interface MenuItem { id: string; name: string; description: string; categoryId: string; price: number; food: "VEG" | "NON_VEG" | "EGG"; prep: number; station: string; available: boolean; popular: boolean; groupIds: string[]; imageUrl: string; tax: number }
export interface MenuGroup { id: string; name: string; required: boolean; min: number; max: number; options: { id: string; name: string; price: number }[] }
export interface Storefront { theme: "cream" | "mint" | "midnight" | "ocean" | "terracotta" | "custom"; font: "editorial" | "modern" | "friendly"; hero: "cover" | "gradient" | "minimal"; layout: "list" | "grid" | "compact"; imageShape: "rounded" | "square" | "circle"; radius: "soft" | "sharp" | "pill"; showPopular: boolean; showImages: boolean; showPrepTime: boolean; showFoodType: boolean; categoryNav: "pills" | "underline"; welcome: string; banner: string; footer: string; social: { instagram: string; maps: string; website: string } }
export interface Menu { table: number | null; restaurant: { name: string; description: string; phone: string; open: boolean; closedReason?: string; hours: string; branch: string; branchId: string; slug: string; brand: { accent: string; cover: string; logo: string }; store: Storefront; poweredBy: string; takeaway: boolean; dineIn: boolean; online: boolean }; categories: { id: string; name: string }[]; items: MenuItem[]; groups: MenuGroup[] }
export interface Quote { subtotal: number; discount: number; tax: number; total: number; coupon?: string }

export type Role = "PLATFORM_ADMIN" | "OWNER" | "BRANCH_MANAGER" | "CHEF" | "COUNTER" | "WAITER";
export interface SessionUser { id: string; name: string; email: string; role: Role; tenantId: string | null; branchIds: string[]; tables: number[] }
export interface PlanFeatures { inventory: boolean; waiterApp: boolean; onlinePayments: boolean; advancedReports: boolean; customBranding: boolean }
export interface Plan { id: string; name: string; tagline: string; price: number; cycleDays: number; trialDays: number; branches: number; staff: number; tables: number; products: number; features: PlanFeatures; active: boolean; highlight: boolean }
export interface TenantInfo { id: string; name: string; slug: string; status: string; planId: string; plan: Plan; trialEnds: number | null; periodEnds: number | null; usage: { branches: number; tables: number; products: number; staff: number }; blocked: string | null; branches: { id: string; name: string }[] }
