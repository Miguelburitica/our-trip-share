"use client";

import { usePathname, useRouter } from "next/navigation";
import { startTransition, useCallback, useEffect, useRef } from "react";
import { SCREEN_LIFE } from "./screen-life";

const ASK_EVERY_MS = 10_000;
/** Reload the copies a bit before the browser drops them, so a tab never goes back to its skeleton. */
const RENEW_MS = SCREEN_LIFE.stale * 1000 * 0.8;

/**
 * Trip screens are kept in memory so moving between them is instant. This notices when they are out
 * of date: on changing screen, coming back to the app or reconnecting it asks for the trip's version,
 * and only if it moved it refreshes, in place and without a skeleton. A refresh also drops the other
 * tabs' copies (they load ahead again), which is why it asks first instead of always refreshing.
 */
export function KeepFresh({ tripId, version }: { tripId: string; version: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const shown = useRef({ version, at: 0 });
  const askedAt = useRef(0);

  useEffect(() => {
    shown.current = { version, at: Date.now() };
  }, [version]);

  const check = useCallback(async () => {
    const now = Date.now();
    if (now - askedAt.current < ASK_EVERY_MS) return;
    askedAt.current = now;
    try {
      const res = await fetch(`/t/${tripId}/version`, { cache: "no-store" });
      if (!res.ok || res.redirected) return;
      const latest = ((await res.json()) as { version: string | null }).version;
      const { version: seen, at } = shown.current;
      if (latest === seen && now - at < RENEW_MS) return;
      // Counts as seen even if the refresh is slow, so it isn't asked for twice.
      shown.current = { version: latest ?? seen, at: now };
      startTransition(() => router.refresh());
    } catch {
      // No signal: what's on screen stays, and the next screen asks again.
      askedAt.current = 0;
    }
  }, [router, tripId]);

  // Not over quick add: nothing there depends on others, and the person is typing.
  const adding = pathname.endsWith("/nuevo");
  useEffect(() => {
    if (!adding) void check();
  }, [adding, check, pathname]);

  useEffect(() => {
    const onVisible = () => void (document.visibilityState === "visible" && check());
    window.addEventListener("online", check);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("online", check);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [check]);

  return null;
}
