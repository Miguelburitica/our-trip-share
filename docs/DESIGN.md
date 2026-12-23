# Our Share — Design system "Tonal"

Approved direction for the app UI. Canvas: https://claude.ai/artifact/Y2cDBED2JYZGcrqgUZsBS4 (page "App · Tonal").

## Principles
1. **Air over density.** One big number, one primary action, and at most one pending item per screen. Everything else is summarized ("y 2 más").
2. **Few colors.** Cool blue-tinted neutrals + navy ink + a single cobalt accent. Hue is never the only signal: labels say "Te deben" / "Debes".
3. **No borders.** Separation comes from tonal surfaces (sand vs white) and spacing, not lines.
4. **Lists show *my share*, and say of what.** The share is the row's big amount and the whole expense goes small below it ("de $540.000"). "Pagué yo" flips them. Icons and badges only when they carry meaning.
5. **Rounded and soft.** Pills for actions, 22–32px radii for surfaces.
6. **Text can be bigger than we drew it.** Rows wrap, buttons use `min-h` (never a fixed `h`), hero amounts use `BigAmount`, chips wrap. Check new screens at 260px wide.

## Tokens

| Token | Value | Use |
|---|---|---|
| `bg` | `#F4F7FB` | App background |
| `surface` | `#FFFFFF` | Cards, lists (shadow `0 1px 2px rgba(14,31,58,.06)`) |
| `tint` | `#E7EEF7` | Hero card, secondary buttons, inputs, chips, my highlighted row |
| `tint-2` | `#D6E1EF` | Other people's avatars, disabled |
| `ink` | `#0E1F3A` | Text, selected states, my avatar, tab bar, positive balance |
| `ink-2` | `#233A5E` | Active tab background |
| `muted` | `#52637E` | Secondary text (≥4.5:1 on bg and tint) |
| `accent` | `#1D5BD6` | Primary CTA only (+, Guardar, Cobrar, Enviar, Entrar), negative balance bars |
| `accent-soft` | `#DFE9FB` | Attention chips (Sin monto), selected preset |
| `accent-text` | `#1946A8` | "Debes" amounts, warnings, text on accent-soft |
| `dashed` | `#B4C3D8` | Unclaimed seat / excluded person outline |

## Logo
A trip pin split in two shares (left `#3D74E6`, right white) on a navy (`ink`) rounded tile. Source: `src/app/icon.svg`; React: `src/app/ui/logo.tsx`; PWA icons in `public/icons/` (the maskable one is full-bleed).

## Type
- **Figtree** (Google Fonts), weights 400/500/600/700, with system-ui fallback.
- Hero amount: 44–54px / 700 / −0.03em / tabular numbers, shrinking to its card (`BigAmount`).
- Screen title: 30px / 700. Section label: 14–15px / 600 (muted for day headers).
- Body/rows: 15px / 600 title + 13px muted subtitle.
- No display or "quirky" faces.

## Components
- **Tab bar:** a floating dark pill (`ink`, 68px tall, inset 16px). The active item is an `ink-2` circle, and the center + is a 52px `accent` circle. Icon-only, with `aria-label`s.
- **Buttons:** pill shape. Primary = `accent`/white; strong secondary = `ink`/`bg`; secondary = `tint`/`ink`; tertiary = text link.
- **Chips:** 36–42px pills; selected = `ink`, unselected = `tint`.
- **Avatars:** circles with initials. Me = `ink`, others = `tint-2`, unclaimed = dashed outline.
- **Lists:** rows grouped by day inside white rounded cards, 62px rows, no dividers.
- **Sheets:** `bg` with a 32px top radius, scrim `rgba(43,36,32,.4)`.
- **Touch targets:** ≥ 44px.
