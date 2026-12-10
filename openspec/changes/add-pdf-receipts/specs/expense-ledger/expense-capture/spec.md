## MODIFIED Requirements

### Requirement: Receipt photo in quick add
Quick add SHALL let a member attach the receipt as a photo or a PDF ("Foto o PDF de la factura"), up to 4 MB. A file declared as PDF SHALL be rejected unless its content starts with the PDF signature. The receipt SHALL be stored privately under its trip and only attached to expenses of that trip; members SHALL open it through a short-lived link. Photos SHALL be stored downscaled; PDFs SHALL be stored as uploaded. When a receipt reader is configured, the receipt SHALL be read to pre-fill the amount, a title from the merchant, and the category; the member reviews and saves. A receipt in another currency than the trip's, an unreadable receipt or a failing reader SHALL NOT block the expense: the receipt stays attached and the member types the amount.

#### Scenario: Reading a bar receipt
- **WHEN** Mateo picks a photo of a Bar Bajo receipt whose total to pay is $96.000 including the tip
- **THEN** quick add shows $96.000, the category Tragos and "Factura · Bar Bajo", and saving records the expense with the photo attached

#### Scenario: Hotel invoice as PDF
- **WHEN** Ana picks the PDF invoice from Hotel Casa San Agustín for $1.240.000
- **THEN** quick add shows $1.240.000, the category Alojamiento and "Factura · Hotel Casa San Agustín", and "Ver factura" on the saved expense opens the PDF

#### Scenario: Something that only claims to be a PDF
- **WHEN** a file sent as application/pdf does not start with "%PDF-"
- **THEN** it is rejected as an unsupported receipt type and nothing is stored

#### Scenario: Reader unavailable
- **WHEN** no reader is configured or it fails
- **THEN** the receipt is still attached and quick add asks for the amount

#### Scenario: Photo from another trip
- **WHEN** an expense is submitted with a receipt path stored under a different trip
- **THEN** it is rejected with a validation error
