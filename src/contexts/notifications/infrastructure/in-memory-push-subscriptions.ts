import type { PrincipalId } from "@/shared-kernel/ids";
import type { Locale } from "@/shared-kernel/locale";
import type { PushSubscriptionRecord, PushSubscriptionRepository } from "../application/ports";

export class InMemoryPushSubscriptionRepository implements PushSubscriptionRepository {
  private subs = new Map<string, PushSubscriptionRecord>();

  async save(sub: PushSubscriptionRecord) {
    this.subs.set(sub.endpoint, sub);
  }
  async remove(endpoint: string) {
    this.subs.delete(endpoint);
  }
  async setLocale(principal: PrincipalId, locale: Locale) {
    for (const [endpoint, sub] of this.subs) if (sub.principalId === principal) this.subs.set(endpoint, { ...sub, locale });
  }
  async listFor(principals: readonly PrincipalId[]) {
    return [...this.subs.values()].filter((s) => principals.includes(s.principalId));
  }
}
