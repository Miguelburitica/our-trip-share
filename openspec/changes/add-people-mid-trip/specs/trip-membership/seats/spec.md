## ADDED Requirements

### Requirement: Add people to a trip under way
Any active member SHALL be able to add a person to a trip that is Activo or Liquidando, as an unlinked seat that is then invited like any other. The name SHALL be required and SHALL NOT repeat another seat's name, ignoring case. New expenses SHALL include the new seat by default; expenses already recorded SHALL NOT change. A Cerrado trip SHALL refuse new people.

#### Scenario: Sofi joins on day two
- **WHEN** the Cartagena trip already has a 120.000 COP dinner split among 4 and Mateo adds "Sofi"
- **THEN** Sofi appears as "Aún no entra" with "Invitar", the dinner still splits 30.000 COP among the same 4, and the next expense includes Sofi by default

#### Scenario: Same name twice
- **WHEN** Mateo adds "ana" and Ana is already on the trip
- **THEN** it is refused with "Ya hay alguien con ese nombre"

#### Scenario: Closed trip
- **WHEN** the trip is Cerrado and someone tries to add "Pablo"
- **THEN** it is refused as an invalid state
