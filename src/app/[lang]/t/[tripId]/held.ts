import "server-only";
import type { I18n } from "@/app/i18n/i18n";
import type { HeldChangeDTO } from "@/contexts/expense-ledger/application/use-cases";
import type { HeldItem } from "./held-changes";


/** Held changes as the lines the approval list shows ("Juli agregó Taxi · $40.000"). */
export function heldItems(i: I18n, changes: readonly HeldChangeDTO[], mySeatId: string, nameOf: (id: string) => string): HeldItem[] {
  const c = i.t.home.held;
  return changes.map((h) => {
    const mine = h.by === mySeatId;
    const what = i.expenseTitle({ title: h.title, category: h.category, status: "complete" });
    const amount = h.amount !== null && h.currency && h.kind !== "deleted" ? ` · ${i.money(h.amount, h.currency)}` : "";
    return {
      id: h.id,
      line: i.f(mine ? c[`${h.kind}Mine`] : c[h.kind], { by: nameOf(h.by), what }) + amount,
      when: i.when(h.at),
      mine,
    };
  });
}
