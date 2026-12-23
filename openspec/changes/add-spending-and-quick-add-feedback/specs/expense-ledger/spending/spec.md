## ADDED Requirements

### Requirement: What I paid is told apart from my share
A member SHALL see, in the trip's currency, the total they paid and the total of their shares, on Inicio and Gastos. Money received SHALL subtract, drafts and deleted expenses SHALL NOT count, and expenses they paid that have no rate yet SHALL be announced as missing from the total. What la vaca paid SHALL NOT count as paid by its holder.

#### Scenario: Airbnb for everyone
- **WHEN** Mateo paid only the 2.400.000 COP Airbnb split among 6, and his shares of all expenses add up to 713.000 COP
- **THEN** he sees "Pagaste $2.400.000" and "Tu parte $713.000"

### Requirement: List of the expenses I paid
Gastos SHALL offer a filter "Pagué yo" with every expense the member paid, including those they don't take part in, showing the amount paid as the main figure and their share below it. In the other filters the share SHALL be the main figure and the whole expense SHALL be shown below it.

#### Scenario: Same expense, both views
- **WHEN** Mateo looks at the 2.400.000 COP Airbnb
- **THEN** "Pagué yo" shows "$2.400.000 / tu parte $400.000" and "Donde estoy" shows "$400.000 / de $2.400.000"
