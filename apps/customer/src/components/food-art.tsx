/** Elegant fallback when a dish has no photo yet: a tinted tile with a simple line illustration chosen by dish/category. */
const ART: Record<string, React.ReactNode> = {
  bowl: <><path d="M8 26h32c0 8-6 14-16 14S8 34 8 26Z" /><path d="M16 20c0-3 3-3 3-6M24 20c0-3 3-3 3-6M32 20c0-3 3-3 3-6" /></>,
  glass: <><path d="M14 10h20l-3 28a3 3 0 0 1-3 3h-8a3 3 0 0 1-3-3L14 10Z" /><path d="M16 20h16M28 6l-4 14" /></>,
  bread: <><circle cx="24" cy="24" r="15" /><path d="M16 20h.01M24 15h.01M31 21h.01M20 29h.01M29 30h.01" /></>,
  dessert: <><path d="M12 28h24l-3 12H15l-3-12Z" /><path d="M14 28c0-8 5-14 10-14s10 6 10 14" /><path d="M24 10v4" /></>,
  skewer: <><path d="M10 38 38 10" /><rect x="14" y="14" width="8" height="8" rx="2" /><rect x="24" y="24" width="8" height="8" rx="2" /></>,
  plate: <><circle cx="24" cy="24" r="15" /><circle cx="24" cy="24" r="8" /></>,
};
const pick = (name: string, cat: string) => { const s = `${name} ${cat}`.toLowerCase(); return /lassi|coffee|tea|juice|drink|beverage|shake|soda/.test(s) ? "glass" : /naan|roti|bread|paratha|dosa|kulcha/.test(s) ? "bread" : /jamun|dessert|sweet|cake|ice|kulfi|halwa/.test(s) ? "dessert" : /tikka|kebab|65|starter|fry|skewer/.test(s) ? "skewer" : /biryani|curry|masala|thali|rice|dal|bowl|main/.test(s) ? "bowl" : "plate"; };
export function FoodArt({ name, category = "", className = "" }: { name: string; category?: string; className?: string }) {
  return (
    <div aria-hidden className={`grid place-items-center text-accent ${className}`} style={{ background: "color-mix(in srgb, var(--accent) 12%, #fff)" }}>
      <svg viewBox="0 0 48 48" className="h-1/2 w-1/2 max-h-14 max-w-14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{ART[pick(name, category)]}</svg>
    </div>
  );
}
