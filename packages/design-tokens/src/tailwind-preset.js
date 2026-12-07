const v = (n) => `var(--${n})`;
/** @type {import('tailwindcss').Config} */
module.exports = {
  theme: {
    extend: {
      colors: {
        bg: v("bg"), surface: v("surface"), "surface-2": v("surface-2"),
        ink: v("text"), "ink-2": v("text-2"), muted: v("muted"), line: v("border"),
        accent: { DEFAULT: v("accent"), soft: v("accent-soft"), ink: v("accent-ink") },
        ok: { DEFAULT: v("ok"), bg: v("ok-bg") }, warn: { DEFAULT: v("warn"), bg: v("warn-bg") },
        bad: { DEFAULT: v("bad"), bg: v("bad-bg") }, info: { DEFAULT: v("info"), bg: v("info-bg") },
      },
      borderRadius: { control: "6px", field: "8px", card: "10px", modal: "14px", panel: "16px" },
      boxShadow: { pop: v("shadow-pop") },
      fontFamily: { sans: ["var(--font-manrope)", "Inter", "system-ui", "sans-serif"], display: ["var(--font-display)", "Georgia", "serif"] },
      fontSize: { page: ["28px", "1.2"], section: ["20px", "1.3"], card: ["16px", "1.4"], kpi: ["30px", "1.2"] },
      spacing: { 18: "72px", 62: "248px" },
    },
  },
};
