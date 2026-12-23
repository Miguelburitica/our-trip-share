## ADDED Requirements

### Requirement: The amount uses the device's keyboard
Quick add SHALL take the amount in a text field that is focused on opening and asks for a numeric keyboard (with a decimal mark for currencies with cents), and SHALL NOT draw its own keypad. Thousands SHALL be grouped while typing, and either "." or "," typed SHALL be the decimal mark. The save button SHALL stay visible above the keyboard.

#### Scenario: Typing pesos
- **WHEN** Mateo opens quick add on his phone and types 184000
- **THEN** the field shows "$184.000" and tapping Guardar records 184.000 COP

### Requirement: Custom category
Quick add SHALL offer "+ Personalizado" after the fixed categories, with a name of up to 40 characters. The expense SHALL be saved with category "otro" and that name as its title; the name SHALL win over the one read from a receipt. Left empty, the expense SHALL be saved as "Otro".

#### Scenario: Souvenirs
- **WHEN** Mateo types 189000, picks "+ Personalizado", names it "Souvenirs" and saves without a photo
- **THEN** Gastos lists "Souvenirs" with 189.000 COP
