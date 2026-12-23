/**
 * How long this device keeps a trip screen it already has (or prefetched) before asking again.
 * Long on purpose: `KeepFresh` is what notices changes, not this clock. Lives only in the browser's
 * memory: `'use cache: private'` never stores a screen on the server.
 */
export const SCREEN_LIFE = { stale: 3600, revalidate: 3600, expire: 7200 };
