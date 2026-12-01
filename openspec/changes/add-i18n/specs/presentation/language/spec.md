## ADDED Requirements

### Requirement: Spanish by default, English on request
The app SHALL speak Spanish (es-CO) unless the person chose English with the language selector or, without a choice, their browser prefers English over Spanish. URLs SHALL be the same in both languages.

#### Scenario: A phone in English opens an invite
- **WHEN** Leo's phone (Accept-Language en-US) opens Mateo's personal link to Cartagena
- **THEN** he sees "Hi Leo" and "Join as Leo", at the same URL Mateo sent

#### Scenario: Choosing a language
- **WHEN** Ana taps "English" in Viaje
- **THEN** every screen, toast and error on that phone is in English from then on, until she taps "Español"

### Requirement: Money and numbers follow the language
Amounts SHALL be shown with the reader's conventions: Spanish groups thousands with dots and uses a decimal comma; English uses commas and a decimal point. Currency symbols SHALL not change.

#### Scenario: The same balance in both languages
- **WHEN** Mateo is owed 1.687.000 COP
- **THEN** Spanish shows "$1.687.000" and English shows "$1,687,000"

#### Scenario: Typing a rate in English
- **WHEN** Caro, in English, adds a US$12.50 expense and types the rate "3,900"
- **THEN** quick add reads 1 USD = 3900 COP and shows "≈ $48,750"; in Spanish she would type "3.900"

### Requirement: Everything the person reads is translated
Screens, server action messages, domain errors, the WhatsApp cobro and invite texts, the daily summary image, the CSV export, the install manifest and the offline page SHALL be available in both languages.

#### Scenario: A domain error in English
- **WHEN** Leo, in English, pastes an album link that is already on the trip
- **THEN** he reads "That album is already on the trip" (Spanish: "Ese álbum ya está en el viaje")

#### Scenario: Exporting in English
- **WHEN** Juli, in English, downloads the CSV
- **THEN** columns are "Date,Expense,Category,…" separated by commas with decimal points, while Spanish keeps ";" and decimal commas
