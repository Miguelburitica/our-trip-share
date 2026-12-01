## Why

Our Share is Spanish-first for Colombian groups, but trips mix in friends who read English (people living abroad, foreign partners). Everything a person sees should be readable for them without changing how the Spanish app looks or reads.

Bounded contexts: presentation (`src/app`) for screens, actions and the PWA; **notifications** (each device's notices in its own language); the shared kernel (stable error keys); **photos** (album service names) and **expense-ledger** (receipt reading notes) stop wording things in Spanish. Trip-membership and settlement only change their error messages into keys.

## What Changes

- Two languages: Spanish (es-CO, the default) and English (en-US). URLs stay the same: the proxy rewrites each page request to the `app/[lang]` root segment from a `locale` cookie, falling back to the browser's Accept-Language, then Spanish. Static shells are prerendered per language.
- Plain typed dictionaries (`src/app/i18n/messages/*.ts`, Spanish and English side by side, TypeScript checks the English tree has every key), a small `format`/`plural` helper and `useI18n()` / `getI18n()`; no library.
- A language selector ("Español · English") on the welcome screen and in Viaje. It sets the cookie for a year, drops the offline copies of screens in the old language, and has the person's push notifications follow.
- Money, numbers and dates follow the language: COP stays `$184.000` in Spanish and becomes `$184,000` in English; dates read "Lunes 30" / "Monday, Nov 30". Typed rates keep the Colombian style in Spanish (`3.900`, `59,5`) and use the US style in English (`3,900`, `59.5`).
- Domain errors become stable keys (`DomainError.key`, e.g. `album_exists`, `{ max }` in details) that screens translate; the domain no longer writes user-facing Spanish.
- Push notifications store the device's language (`push_subscriptions.locale`) and are written in it, including the evening digest.
- Also in both languages: server action messages, the WhatsApp cobro and invite texts, the daily summary image, the CSV export (English uses `,` and decimal points), the PWA manifest and the service worker's offline page.

## Impact

- Routes move under `src/app/[lang]/` (URLs unchanged); `src/proxy.ts` rewrites; `/api` and files with extensions stay outside.
- Migration `20261130000020_push_locale.sql` (`locale text not null default 'es'`, `es|en`).
- `DomainError(code, key, details)`; `ReceiptPrefill.note` is a code; `AlbumDTO.label` replaces `name`; `PublicTripInfo.potSeatId`.
