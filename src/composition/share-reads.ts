import { AsyncLocalStorage } from "node:async_hooks";

const scope = new AsyncLocalStorage<Map<unknown, Map<string, unknown>>>();

/**
 * Runs read-only work in which a repository read wrapped by `shareable` happens once per argument.
 * For work outside a screen render: in one, Next.js already merges identical requests.
 * Never wrap a write: it must see what it just saved, and its conflict retries must read again.
 */
export const sharingReads = <R>(work: () => Promise<R>): Promise<R> => scope.run(new Map(), work);

/** Outside `sharingReads` the read runs every time. */
export function shareable<A extends string[], R>(read: (...args: A) => R): (...args: A) => R {
  return (...args) => {
    const seen = scope.getStore();
    if (!seen) return read(...args);
    const mine = seen.get(read) ?? new Map<string, unknown>();
    seen.set(read, mine);
    const key = JSON.stringify(args);
    if (!mine.has(key)) mine.set(key, read(...args));
    return mine.get(key) as R;
  };
}
