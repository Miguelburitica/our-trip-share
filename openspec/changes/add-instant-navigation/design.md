## Context

Next.js 16 with Cache Components and Partial Prefetching. Each trip screen is a server component behind `loading.tsx`. `currentPrincipal()` awaits `connection()`, which excludes everything after it from prefetching and from the router's cache.

## Options

| | Revisit | First visit | Others' changes | Cost |
| --- | --- | --- | --- | --- |
| A. `experimental.staleTimes.dynamic` | instant | skeleton | unseen until it expires | one line, experimental |
| B. TanStack Query | instant | instant with prefetch | refetch in background | rewrite ~7 screens as client components, a read API with its own authorization, cache keys and invalidation for ~25 actions, more JavaScript |
| **C. `'use cache: private'` + prefetch + version check** | instant | instant | refresh only when changed | small; stays on server components |

C is chosen. It is the framework's documented way to make signed-in screens instant, and every Server Action already clears this cache through `revalidatePath`. B becomes worth it if the app needs optimistic edits across screens, live polling, or data that survives a reload; nothing here blocks it.

## Decisions

1. **Screens are private caches (presentation).** Each page reads `params`/`searchParams` and renders a `'use cache: private'` component with `SCREEN_LIFE` (1 hour in the browser). Next.js never stores these on the server, so no person's data can reach another through a shared cache.
2. **`sessionPrincipal()` (composition).** The session read without `connection()`, which is forbidden in a private cache. `currentPrincipal()` keeps it for everything else. Authorization is unchanged: every render checks the session and the seat.
3. **`tripVersion()` (composition).** A hash of everything the trip screens show this person, through the same use cases. A hash needs no schema change and can't miss a table the screens read, unlike a "last updated" column. The Bogotá day is included, so "Hoy" can't go stale overnight.
4. **`KeepFresh` (presentation).** The layout renders the version with the screen; the client compares it with `/version`. It is a plain `fetch`: with no signal it fails quietly and the cached screens stay. `router.refresh()` also clears the other tabs' cache, so calling it on every visit would bring the skeletons back; hence "ask first, refresh only if changed".
5. **`sharingReads()` (composition).** The version check calls eleven use cases, each reading the trip. Next.js merges identical requests only inside a render, not in a route, so the check runs in a scope where `trips.get` and `expenses.listByTrip` read once. Nothing is remembered outside it: writes and their conflict retries always read fresh data.

## Risks

- **Seeing another person's change late.** Bounded: checked on each screen change (at most every 10 s) and on returning to the app. Server-side version checks still reject an edit made on old data (`expectedMoneyVersion`).
- **Shared phone.** Signing in or out changes cookies in a Server Action, which makes Next.js drop the whole client cache.
- **Load.** Opening a trip renders its tabs once, and a real change renders them again. Links to individual expenses are not loaded ahead for this reason.
