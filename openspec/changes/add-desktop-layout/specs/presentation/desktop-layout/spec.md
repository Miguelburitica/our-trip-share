## Purpose

How Our Share uses a computer screen while the phone stays as it is.

## ADDED Requirements

### Requirement: Desktop shell for trip screens
At a viewport width of 1024px or more, trip screens SHALL show a side menu instead of the floating tab bar. The side menu SHALL show the app logo, the current trip with a way to change trips, links to Inicio, Gastos, Cuentas, Viaje and Fotos with the current one marked, a "Nuevo gasto" button (absent when the trip is closed) and the member with a link to Mis viajes. Content SHALL be at most 1120px wide. Below 1024px the screens SHALL look and behave as before: one 480px column and the floating tab bar.

#### Scenario: On the Mac
- **WHEN** Mateo opens the Cartagena trip in a 1440px browser window
- **THEN** he sees the side menu with Inicio marked and no tab bar at the bottom

#### Scenario: On the phone
- **WHEN** Mateo opens the same trip on a 390px phone
- **THEN** the screen is the single column with the floating tab bar, as before

#### Scenario: A closed trip
- **WHEN** the trip is closed
- **THEN** the side menu has no "Nuevo gasto" button

### Requirement: Screens use the width on desktop
At 1024px or more: Inicio SHALL show the balance and "Para ti" beside the latest expenses and the balance of each person; Gastos SHALL show the list beside the selected expense's detail, with the selected row marked; Cuentas SHALL show the transfers beside the balances per person, la vaca and the group summary; Viaje SHALL show the people beside the trip link and "Más…", with "Más…" open; Fotos and Mis viajes SHALL show their items as a grid of cards. "Cómo te pagan" SHALL follow the same rule as on the phone: on the main screen only while no payment detail is saved, otherwise inside "Más…". Sign-in, new trip and the other screens outside a trip SHALL stay centered at 480px.

#### Scenario: Reviewing an expense
- **WHEN** Mateo, on the Mac, clicks "Cena en Getsemaní" in Gastos
- **THEN** its detail opens on the right while the list stays on the left with that row marked

#### Scenario: Viaje with a saved payment detail
- **WHEN** Leo has saved his Nequi and opens Viaje on the Mac
- **THEN** "Más…" is open and "Cómo te pagan" is inside it, not in the left column

### Requirement: Quick add as a side panel with the keyboard
At 1024px or more, "Nuevo gasto" SHALL open as a panel on the right over the screen it was opened from, without the on-screen keypad. Typing digits and the decimal mark SHALL enter the amount and Backspace SHALL delete, except while a text field has focus. Enter SHALL save when the expense can be saved, and Escape SHALL close the panel. A receipt photo or PDF SHALL be accepted by dropping it on the panel or pasting it, and read as when picked. On the phone quick add SHALL stay full screen with its keypad.

#### Scenario: Typing an amount
- **WHEN** Mateo opens "Nuevo gasto" on the Mac from Gastos and types 291500 then presses Enter
- **THEN** the expense of $291.500 is saved and Gastos is still visible behind the panel

#### Scenario: Pasting a receipt
- **WHEN** he pastes a screenshot of a receipt into the panel
- **THEN** it is attached and read as if picked with "Foto o PDF de la factura"
