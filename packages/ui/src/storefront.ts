import type { Storefront } from "@repo/types";

/** Colour sets for the customer ordering page. "custom" uses the restaurant's own brand colour on the cream base. */
export const THEMES = {
  cream: { bg: "#FAF6EF", surface: "#FFFFFF", surface2: "#F3ECE0", text: "#20221F", text2: "#6F6A60", border: "#EADFCF", accent: "#52634A" },
  mint: { bg: "#F1F8F4", surface: "#FFFFFF", surface2: "#E4F0E9", text: "#14281F", text2: "#5A7266", border: "#D5E6DC", accent: "#1F8A5B" },
  midnight: { bg: "#14151A", surface: "#1E2028", surface2: "#272A34", text: "#F2F2F5", text2: "#A3A6B3", border: "#2D303B", accent: "#E2A84B" },
  ocean: { bg: "#F2F7FB", surface: "#FFFFFF", surface2: "#E6EFF7", text: "#0F2233", text2: "#566E82", border: "#D6E3EE", accent: "#1F6FB5" },
  terracotta: { bg: "#FBF3EE", surface: "#FFFFFF", surface2: "#F5E6DD", text: "#2B1A14", text2: "#7A5F54", border: "#EEDACF", accent: "#B8532F" },
} as const;
export const RADIUS = { soft: { card: "24px", img: "16px", btn: "999px" }, sharp: { card: "6px", img: "4px", btn: "6px" }, pill: { card: "32px", img: "26px", btn: "999px" } } as const;
export const FONT_STACKS = { editorial: { display: "var(--font-display)", body: "var(--font-manrope)" }, modern: { display: "var(--font-manrope)", body: "var(--font-manrope)" }, friendly: { display: "var(--font-nunito)", body: "var(--font-nunito)" } } as const;
/** Readable text colour for a given background hex. */
export const inkFor = (hex: string) => { const n = parseInt(hex.slice(1), 16), l = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; return l > 0.62 ? "#20221F" : "#FFFFFF"; };
export function themeVars(store: Storefront, brandAccent: string): Record<string, string> {
  const valid = /^#[0-9a-fA-F]{6}$/.test(brandAccent), base = store.theme === "custom" ? THEMES.cream : THEMES[store.theme], accent = store.theme === "custom" && valid ? brandAccent : base.accent, r = RADIUS[store.radius], f = FONT_STACKS[store.font];
  return { "--bg": base.bg, "--surface": base.surface, "--surface-2": base.surface2, "--text": base.text, "--text-2": base.text2, "--border": base.border, "--accent": accent, "--accent-ink": inkFor(accent), "--accent-soft": `color-mix(in srgb, ${accent} 14%, ${base.surface})`, "--r-card": r.card, "--r-img": r.img, "--r-btn": r.btn, "--font-display-x": f.display, "--font-body-x": f.body };
}
