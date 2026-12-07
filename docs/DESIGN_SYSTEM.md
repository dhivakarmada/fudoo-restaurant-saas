# Design system (implemented subset)

Source of truth: `packages/design-tokens/src/tokens.css` and `tailwind-preset.js`.

- Colour: warm-neutral light theme; accent `#52634A` used only for primary actions, active nav and the key chart series. Semantic colours: green = paid/ready, amber = new/unpaid/attention, red = failed/danger, blue = informational. Status is always label + icon + colour.
- Type: Manrope (via `next/font`), tabular numerals globally. Page 28px/600, card 16px/600, KPI 30px/600, body 14px.
- Spacing: 4px scale. Sidebar 248px expanded / 72px collapsed. Radii: field 8, card 10, modal 14, panel 16.
- Motion: 150–240ms transitions only; `prefers-reduced-motion` disables all animation.
- Components: see `packages/ui/src`. Reuse these; do not re-implement per app.
