export const LINKS = {
  admin: process.env.NEXT_PUBLIC_ADMIN_URL ?? "http://localhost:3001",
  kitchen: process.env.NEXT_PUBLIC_KITCHEN_URL ?? "http://localhost:3002",
  counter: process.env.NEXT_PUBLIC_COUNTER_URL ?? "http://localhost:3003",
  waiter: process.env.NEXT_PUBLIC_WAITER_URL ?? "http://localhost:3004",
};
export const money = (n: number) => "₹" + n.toLocaleString("en-IN");
