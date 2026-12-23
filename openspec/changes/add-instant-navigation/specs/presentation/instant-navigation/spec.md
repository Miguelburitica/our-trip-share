## ADDED Requirements

### Requirement: Moving between a trip's tabs is instant
The app SHALL show a trip tab's content without a skeleton and without waiting for the network when the tab was visited before or has finished loading ahead.

#### Scenario: Going back to a tab
- **WHEN** Miguel opens Inicio, then Gastos, then taps Inicio again
- **THEN** Inicio shows at once, with no skeleton and without waiting for the network

#### Scenario: First visit to a tab
- **WHEN** a trip has been open long enough for its tabs to load ahead, and Miguel taps Cuentas for the first time
- **THEN** Cuentas shows at once with its data

#### Scenario: Filters in Gastos
- **WHEN** Miguel changes the filter from "Donde estoy" to "Pagué yo"
- **THEN** the list changes without a skeleton

### Requirement: Own changes show at once
The app SHALL show a person's own saved change on every trip screen the next time it is seen.

#### Scenario: New expense
- **WHEN** Miguel has seen Inicio and Gastos and saves an expense of $80.000 COP
- **THEN** Gastos lists it and Inicio's balance counts it, without reloading the app

### Requirement: Changes by others reach cached screens
The app SHALL check whether the trip changed when the person changes screen (at most every 10 seconds), returns to the app or reconnects, and SHALL update the screen in place, without a skeleton, only when it did.

#### Scenario: Someone else adds an expense
- **WHEN** Ana saves an expense of $50.000 COP that includes Miguel, and Miguel then switches tab
- **THEN** the tab shows at once and updates to count Ana's expense

#### Scenario: Nothing changed
- **WHEN** Miguel switches tab and nobody changed the trip
- **THEN** the check finds the same version and nothing is refreshed

#### Scenario: No signal
- **WHEN** the check fails because there is no connection
- **THEN** the current screen stays as it is, with no error and no reload

### Requirement: Cached screens belong to one person
Trip screens SHALL be cached only in the browser's memory, never on the server, and SHALL be dropped when the session changes on that device.

#### Scenario: Signing out on a shared phone
- **WHEN** Miguel signs out and Ana signs in without closing the app
- **THEN** no trip screen rendered for Miguel is shown to Ana
