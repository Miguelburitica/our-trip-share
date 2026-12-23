import type { ExpenseDTO } from "@/contexts/expense-ledger/application/use-cases";
import { getI18n } from "@/app/i18n/server";

/**
 * A list row's amount with what it's part of, so a share never reads as the whole expense:
 * "$90.000 / de $540.000", or in "Pagué yo" "$540.000 / tu parte $90.000".
 */
export async function RowAmount({ expense: e, currency, show = "share" }: { expense: ExpenseDTO; currency: string; show?: "share" | "paid" }) {
  const { t, f, money } = await getI18n();
  const copy = t.expenses.list;
  const total = e.baseAmount === null ? null : money(e.baseAmount, currency);
  const share = e.myShare === null ? null : money(e.myShare, currency);
  const [main, detail] =
    show === "paid" && e.myPaid !== null
      ? [money(e.myPaid, currency), share === null ? copy.noShare : e.myShare === e.myPaid ? null : f(copy.shareOfIt, { share })]
      : [share, total === null || total === share ? null : f(copy.ofTotal, { total })];
  return (
    <span className="ml-auto flex flex-none flex-col items-end">
      {main === null ? <span className="text-sm text-muted">{copy.notIn}</span> : <span className="tabular text-[15px] font-semibold">{main}</span>}
      {detail && <span className="tabular text-[13px] text-muted">{detail}</span>}
    </span>
  );
}
