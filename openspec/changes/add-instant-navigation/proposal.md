## Why

Moving between a trip's tabs feels slow: every change shows the loading skeleton, even for a screen seen two seconds ago. Measured on a production build with 300 ms of network per request (phone viewport):

| Step | Time to content | Skeleton | Requests |
| --- | --- | --- | --- |
| Tab, first visit | 386–437 ms | yes | 1 |
| Tab, seen before | 370–386 ms | yes | 1 |
| Browser back | 21 ms | no | 0 |

Cause: trip screens are rendered on request, and the Next.js router keeps such screens for 0 seconds. Only the browser's own back button reuses them. Prefetching a tab brings its skeleton, never its data.

Bounded contexts: **presentation** and the composition root. No domain rule, balance or database changes.

After this change, same measurement: 59–86 ms for every tab, first visit or not, no skeleton. "+" opens in 113 ms (886 ms before).

## What Changes

- Trip screens are kept in the phone's memory and reused: going back to a tab makes no request and shows no skeleton.
- The tabs, "+" and the Gastos filters are loaded ahead with their data, so the first visit is instant too.
- Freshness is checked separately. The app asks a small endpoint whether the trip changed (on changing screen, on coming back to the app, on reconnecting). Only if it did, the screen updates in place, without a skeleton.
- One's own changes keep showing at once, as today.

## Alternatives considered

TanStack Query was explored and not chosen: see `design.md`. It gives the same result here, but needs every screen rewritten as a client component plus a read API.

## Impact

- All screens under `/t/[tripId]`, tab bar, side menu, trip layout; new route `/t/[tripId]/version`.
- `composition/auth.ts` (a session read usable inside a cached screen) and `composition/container.ts` (the version check reads the trip and its expenses once).
- More server renders in the background: opening a trip also renders its other tabs once.
- No new dependency.
