## Why

Feedback from a friend using the app on a trip: they couldn't tell how much they had paid (lists only showed their share of each expense), screens broke with a large font size, the on-screen keypad duplicated the phone's keyboard, and an expense could only be named by attaching a receipt.

Bounded contexts: **expense-ledger** (read side only) and **presentation**. No rule, balance or database changes.

## What Changes

- Inicio and Gastos show "Pagaste" (out of my pocket) next to "Tu parte". Gastos adds the filter "Pagué yo", and every row says what the share is part of ("de $540.000").
- Quick add's amount is a text field using the device's numeric keyboard; the keypad is gone. Guardar stays above the keyboard.
- Categories gain "+ Personalizado", with a name. It is stored as category "otro" with that title.
- Screens hold up with large text and zoomed or narrow viewports: rows and chips wrap, buttons grow, hero amounts shrink to fit.

## Impact

- `ExpenseDTO` gains `myPaid` and `paidByMe`; new `spendingOf`. Quick add, Gastos, Inicio, detail, Cuentas and the public summary; copy ES/EN.
