## ADDED Requirements

### Requirement: Viaje puts occasional options under "Más…"
The Viaje screen SHALL show the trip link, the people and the member's payment details first. Tools, notifications on this device, opening the session on another device, language and la vaca SHALL be inside one "Más…" section that is collapsed when the screen opens. La vaca SHALL be presented as optional, and screens other than Viaje SHALL NOT mention it until the trip has one.

#### Scenario: A trip without vaca
- **WHEN** Mateo opens Viaje on a trip with no vaca
- **THEN** he sees Personas and Cómo te pagan, and "¿Quién guarda la plata?" only appears after opening "Más…"

#### Scenario: A trip with vaca
- **WHEN** the trip has a vaca kept by Juli with 300.000 COP
- **THEN** Inicio, Cuentas and quick add show it as before, and Viaje shows "La guarda Juli" inside "Más…"
