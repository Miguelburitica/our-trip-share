## Context

Next 16 with Cache Components and partial prefetching: trip screens stream behind static shells (tab bar, skeletons). The bundled guide (`node_modules/next/dist/docs/01-app/02-guides/internationalization.md`) recommends an `app/[lang]` root segment read through `next/root-params`, normally with `/en/...` URLs. The product wants the same URLs in both languages (shared links, QR codes and invites must not carry a language).

## Decisions

- **Rewrite, not redirect** (presentation): `src/proxy.ts` rewrites `/t/x` to `/es/t/x` or `/en/t/x`. Server Components read the language with `lang()` from `next/root-params`, so static shells and `loading.tsx` render per language and nothing reads cookies outside Suspense. Server Actions and Route Handlers, which can't read root params, decide the same way from the cookie and Accept-Language (`negotiateLocale` in the shared kernel, used by both). Route handlers under `[lang]` also get `lang` in `params`.
- **Dictionaries, no library** (presentation): `messages({ es, en })` per area, composed by `gen-dictionaries.sh` into `dictionaries.ts`. Strings only (placeholders `{name}`, `{ one, other }` plurals), so both dictionaries ship to the browser and work offline from the service worker's cache. `makeI18n(locale)` bundles the dictionary with money/rate/date helpers bound to the locale.
- **Errors as keys** (shared kernel → presentation): `DomainError.key` is a typed union (`DOMAIN_ERROR_KEYS`); `ErrorCopy = Record<DomainErrorKey, string>` makes a missing translation a type error. Broken invariants use `internal` with `details.reason` for logs.
- **Notifications per device** (notifications): `Delivery.message` is `(locale) => PushMessage`; the use case renders it with each subscription's `locale`. The domain keeps its own Spanish and English sentences (it doesn't import presentation). `ExpenseLabel` and album names are rendered per language too.
- **Rates in English** (presentation): commas group thousands and the dot is the decimal mark (`3,900`, `4,215.75`, `59.5`); `3.900` therefore means 3.9, as an English reader would expect. Amount fields in English also accept `12,50` as cents for currencies with decimals. Quick add's keypad keeps an internal "," and only shows "." in English.

## Risks

- Browsers often fetch the manifest without cookies: its language follows Accept-Language unless the cookie is sent.
- Pages cached offline before a language switch are deleted by the selector; other devices keep their own cache until they reload.
