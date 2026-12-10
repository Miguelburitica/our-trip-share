/** Each person's balance as a bar: navy when owed, accent when they owe. Cuentas, and Inicio on the Mac. */
export function BalanceBars({ rows }: { rows: { id: string; name: string; balance: number; amount: string }[] }) {
  const max = Math.max(1, ...rows.map((x) => Math.abs(x.balance)));
  return (
    <>
      {[...rows]
        .sort((x, y) => y.balance - x.balance)
        .map((x) => (
          <div key={x.id} className="grid grid-cols-[64px_1fr_104px] items-center gap-2.5 text-sm">
            <span className="font-medium">{x.name}</span>
            <span className="relative h-2 overflow-hidden rounded-full bg-tint">
              <span
                className={`absolute inset-y-0 left-0 rounded-full ${x.balance >= 0 ? "bg-ink" : "bg-accent"}`}
                style={{ width: `${Math.max(3, Math.round((Math.abs(x.balance) / max) * 100))}%` }}
              />
            </span>
            <span className={`tabular text-right font-semibold ${x.balance < 0 ? "text-accent-text" : ""}`}>
              {x.balance > 0 ? "+" : ""}
              {x.amount}
            </span>
          </div>
        ))}
    </>
  );
}
