# Design change requests

No changes to approved global tokens, typography, spacing or navigation have been made.

## Clarifications to review (not changes)
| # | Item | Note |
|---|------|------|
| 1 | Dark theme for admin | The Master Design System defines a dark palette only for kitchen. `tokens.css` adds a dark variant for the admin shell (same hue family) so the UI follows the OS/theme toggle. Please approve or remove. |
| 2 | Warning text colour | `#C58B37` on `#F8EFDD` fails WCAG AA contrast for small text, so warning text/icons use a darker `#9A6A1F`. The semantic amber itself is unchanged. |
| 3 | Dashboard endpoint | `GET /api/v1/reports/dashboard` is needed in the API specification. |
| 4 | Counter display theme | The spec asks for a "high-visibility" counter without a theme. It uses the standard light tokens with very large type. Approve, or specify a dark counter theme. |
| 5 | Customer food imagery | No photography assets exist yet. Dishes use initial tiles with a consistent size and shape until real images are supplied. |
| 6 | Customer app theme | The customer app overrides a few tokens locally (warm cream background, softer borders) and uses Fraunces for headings and the restaurant's brand colour. This is the "controlled brand theme" from the design system, but the palette and serif are new. Please approve. |
| 7 | Website | The marketing site reuses the tokens and Fraunces display type. |
| 8 | Kitchen layouts | Three board layouts (by status, by station, compact grid) and a restaurant header instead of the platform mark. The Master Design System describes only the status board. Please approve. |
| 9 | Website motion | Scroll reveals, a looping order-flow demo and a marquee. All animation is disabled under `prefers-reduced-motion`. |
| 10 | Unified sign-in + recovery screens | One sign-in page (split brand panel + form) and a three-method recovery page with the 16-box recovery-key input. New components, existing tokens only. Please approve. |
| 11 | Ordering-page themes | Five customer-page colour sets (cream, mint, midnight, ocean, terracotta) selectable per restaurant. Outside the single warm-neutral palette; they apply only to the customer page. Please approve. |
| 12 | Payments & security pages | Payment-gateway form, refunds dialog, security settings and a setup checklist, built from existing tokens. |
