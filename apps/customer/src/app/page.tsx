import { QrCode, Store } from "lucide-react";

/** There is no demo restaurant: every restaurant has its own link (/r/<name>) and every table its own QR code. */
export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-6 px-6 text-center">
      <span className="grid h-16 w-16 place-items-center rounded-full bg-accent-soft text-accent"><QrCode size={30} aria-hidden /></span>
      <div><h1 className="font-display text-4xl font-semibold">Scan to order</h1><p className="mt-2 text-ink-2">Scan the QR code on your table to browse the menu and order. For takeaway, open the link the restaurant shared with you.</p></div>
      <p className="flex items-center gap-2 text-xs text-ink-2"><Store size={14} aria-hidden />Restaurant owner? Manage your restaurant from your dashboard.</p>
    </main>
  );
}
