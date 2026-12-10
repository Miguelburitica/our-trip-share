## 1. Desktop shell

- [x] 1.1 Side menu (`src/app/ui/side-nav.tsx`) shown from 1024px; tab bar hidden from 1024px; content up to 1120px; copy ES/EN; verify at 1440px and 390px in the browser

## 2. Screens

- [x] 2.1 Inicio in two columns with balances per person on desktop; verify in the browser
- [x] 2.2 Gastos list + detail side by side (shared list component, selected row, empty hint); verify in the browser
- [x] 2.3 Cuentas in two columns; verify in the browser
- [x] 2.4 Viaje in two columns with "Más…" open on desktop, keeping the "Cómo te pagan" rule and `viaje#pagos`; verify in the browser
- [x] 2.5 Fotos and Mis viajes as card grids; verify in the browser

## 3. Quick add

- [x] 3.1 `@panel` slot with intercepted `(.)nuevo`, default, root and catch-all pages; quick add as a right panel on desktop; verify opening from Gastos keeps Gastos behind, and the phone keeps the full screen
- [x] 3.2 Keyboard (digits, decimal, Backspace, Enter, Escape) and drop/paste of a receipt on desktop; verify in the browser

## 4. Checks

- [x] 4.1 `npx tsc --noEmit`, `npx eslint src`, `npm test`; compare 390px screens before and after
