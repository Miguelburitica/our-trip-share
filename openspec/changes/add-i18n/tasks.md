## 1. Shared kernel and domain

- [x] 1.1 `Locale`, `negotiateLocale` (cookie, then Accept-Language, then Spanish); verify with Vitest (`locale.test.ts`)
- [x] 1.2 `DomainError(code, key, details)` with the typed `DOMAIN_ERROR_KEYS`; every context throws keys; verify with `npx tsc --noEmit` and Vitest
- [x] 1.3 Receipt reading notes as codes; album names per language (`albumName`); verify with Vitest

## 2. Notifications

- [x] 2.1 Messages per language (`Delivery.message(locale)`), digest included; verify with Vitest (`messages.test.ts`)
- [x] 2.2 `push_subscriptions.locale` (migration), saved on subscribe and updated by the selector; verify with `npm run test:db` and `npx supabase test db`

## 3. Presentation

- [x] 3.1 Routes under `app/[lang]`, proxy rewrite, root layout with `<html lang>` and `I18nProvider`; verify both languages at the same URL in the browser
- [x] 3.2 Dictionaries per area (`src/app/i18n/messages`) and every screen, client component and server action translated; verify by diffing every screen's Spanish text against the previous commit (only whitespace and the new selector differ) and reading the English ones
- [x] 3.3 Money, rates and dates per language (`src/app/ui/money.ts`); verify with Vitest (`money.test.ts`)
- [x] 3.4 Language selector on the welcome screen and in Viaje; verify in the browser
- [x] 3.5 Daily summary image, CSV export, cobro and invite texts, manifest, offline page; verify with Vitest (`csv.test.ts`, `cobro.test.ts`) and by fetching them in both languages
- [x] 3.6 `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run test:db`, `npx supabase test db`, `openspec validate --all`, `npm run build`
