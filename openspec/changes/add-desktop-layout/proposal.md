## Why

The owner reviews the trip on a Mac (1280–1600px browser). Every screen is a 480px phone column with a bottom tab bar, so on a computer it looks like a phone in the middle of the screen and wastes the width: expenses and their detail can't be seen together, and Cuentas stacks what fits side by side.

Bounded context: **presentation** only (the trip shell and screen layouts). No domain, data or rule changes. Design: canvas "Our Share · Escritorio" (https://claude.ai/artifact/LhAY3STDwg9vuQnb5G7gN9), approved by the user.

## What Changes

- From 1024px wide, the trip screens use a desktop shell: a light 248px side menu (logo, current trip with "Cambiar de viaje", Inicio · Gastos · Cuentas · Viaje · Fotos, the accent "+ Nuevo gasto" button, and the member with "Mis viajes") replaces the floating tab bar. Content runs up to 1120px wide, centered in the space beside the menu.
- Inicio: two columns. Balance and "Para ti" on the left; "Lo último", "Ver todos los gastos" and the group's balances per person on the right (balances per person only on desktop).
- Gastos: the list and the selected expense side by side. `/gastos` shows the list with "Elige un gasto para ver el detalle"; `/gastos/[id]` shows the list with that row highlighted and the detail on the right.
- Nuevo gasto: a 560px panel on the right over the current screen (intercepted route; a direct load of `/nuevo` shows the panel over an empty backdrop). The amount is typed with the keyboard instead of the on-screen keypad; Enter saves, Esc closes, and a receipt can be dropped on the panel or pasted.
- Cuentas: two columns. Transfers and the settle-up/close steps on the left; balances per person, la vaca and the group summary on the right.
- Viaje: two columns. Personas and "Cómo te pagan" (while none is saved) on the left; the trip link and "Más…" on the right, where "Más…" stays open. Once a payment detail is saved, "Cómo te pagan" stays inside "Más…" and `viaje#pagos` still lands there.
- Fotos as a grid of album cards; Mis viajes as a grid of trip cards. Entrar, Nuevo viaje and the other standalone screens stay centered at 480px.
- Below 1024px nothing changes: one 480px column and the floating tab bar.

## Impact

- `src/app/[lang]/t/[tripId]/layout.tsx`, new side menu `src/app/ui/side-nav.tsx`, `src/app/ui/tab-bar.tsx` (hidden on desktop), `src/app/ui/styles.ts`.
- Screens: Inicio, Gastos (list extracted to a shared component, used by the detail page on desktop), detail, quick add (panel + keyboard), Cuentas, Viaje, Fotos, Mis viajes.
- New parallel slot `@panel` with the intercepted `(.)nuevo` route, `default`, root and catch-all pages that render nothing.
- Copy (ES/EN): side menu labels, the empty detail hint, the keyboard hint in quick add.
