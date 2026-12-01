## ADDED Requirements

### Requirement: Domain errors carry keys, not words
Every DomainError SHALL carry a stable code and a key from a closed list; values the message needs (like a maximum) SHALL travel in its details. The presentation layer SHALL word them in the reader's language, falling back to the code's generic text.

#### Scenario: A limit with a number
- **WHEN** a trip already has 10 albums and someone adds another
- **THEN** the error has key `albums_too_many` with `{ max: 10 }`, shown as "Un viaje tiene hasta 10 álbumes" or "A trip can have up to 10 albums"
