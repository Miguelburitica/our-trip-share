## ADDED Requirements

### Requirement: Viaje puts occasional options under "Más…"
The Viaje screen SHALL show the trip link and the people first. "Cómo te pagan" SHALL be on the main screen only while the member has no payment detail saved; once they have one, it SHALL move inside "Más…", and links to it (Cuentas › "Cambiar") SHALL open "Más…" there. Tools, notifications on this device, opening the session on another device, language and la vaca SHALL be inside one "Más…" section that is collapsed when the screen opens. La vaca SHALL be presented as optional, and screens other than Viaje SHALL NOT mention it until the trip has one.

#### Scenario: A trip without vaca
- **WHEN** Mateo opens Viaje on a trip with no vaca
- **THEN** he sees Personas and Cómo te pagan, and "¿Quién guarda la plata?" only appears after opening "Más…"

#### Scenario: A trip with vaca
- **WHEN** the trip has a vaca kept by Juli with 300.000 COP
- **THEN** Inicio, Cuentas and quick add show it as before, and Viaje shows "La guarda Juli" inside "Más…"

#### Scenario: Payment details already saved
- **WHEN** Leo has saved his Nequi and opens Viaje
- **THEN** "Cómo te pagan" is not on the main screen but inside "Más…", and tapping "Cambiar" next to his Nequi in Cuentas opens Viaje with "Más…" open at "Cómo te pagan"
