## 1. Composition

- [x] 1.1 `sessionPrincipal()` and `requireSessionPrincipal()`; verify with `npx tsc --noEmit` and `next build`
- [x] 1.2 `tripVersion()`; verify with `npm test` (same data same version; changes with an expense, a payment, an album; differs per person's notices)
- [x] 1.3 `sharingReads()`: one read of the trip and its expenses per version check; verify with `npm test` (counts reads, and that outside the scope every call reads)

## 2. Screens

- [x] 2.1 Inicio, Gastos, detail, Cuentas, Viaje, Fotos and quick add as private caches; verify with `next build` and the navigation measurement
- [x] 2.2 Load ahead the tabs, side menu, "+" and Gastos filters; verify with the navigation measurement (0 requests, no skeleton)

## 3. Freshness

- [x] 3.1 `/t/[tripId]/version` and `KeepFresh`; verify in the browser (someone else's change arrives, nothing changed makes no screen request, no signal keeps the screen)
- [x] 3.2 Own changes; verify in the browser (new expense shows on Gastos and Inicio already seen)

## 4. Checks

- [x] 4.1 `npm test`, `npx tsc --noEmit`, `npm run lint`, `next build`, and the quick add flows on phone and desktop
- [x] 4.2 Sign out and sign in as another person on one device; verified in the browser with the Supabase backend against a stub server
- [ ] 4.3 Compare the feel on a real phone in production
