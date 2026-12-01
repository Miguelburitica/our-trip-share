## ADDED Requirements

### Requirement: Each device gets notices in its language
A push subscription SHALL remember the app's language when notifications were turned on, and SHALL follow later changes of the language selector by the same person. Every notice, including the evening digest, SHALL be written in that language.

#### Scenario: Two phones, two languages
- **WHEN** Mateo records a 18.000 COP toll Leo paid, and Leo's phone is in English while Ana's is in Spanish
- **THEN** Leo reads "Mateo noted that you paid $18,000 · Peaje" and a Spanish phone would read "Mateo anotó que pagaste $18.000 · Peaje"

#### Scenario: The digest in English
- **WHEN** the evening digest goes to a phone in English for a day with 7 expenses and a balance of −230.000 COP
- **THEN** it reads "Today in Cartagena" / "7 expenses · you owe $230,000"
