## Purpose

How a person reaches their trips from more than one device.

## ADDED Requirements

### Requirement: Open the session on another device
A signed-in account SHALL be able to create a link and QR that signs another device into the same account without an email code. The link SHALL be created on the server for the caller's own verified account, SHALL work only once, and SHALL expire after one hour. Opening the link SHALL NOT sign in by itself: the person SHALL confirm with a tap, so that link previews cannot use it up. A failed or reused link SHALL leave the device's current session as it was. A guest without an email SHALL be asked to save their access first.

#### Scenario: From the Mac to the phone
- **WHEN** Mateo taps "Crear enlace" in Viaje on his Mac and scans the QR with his phone, then taps "Abrir aquí"
- **THEN** his phone is signed in as Mateo and opens the Cartagena trip, without an email code

#### Scenario: The link is used twice
- **WHEN** the same link is opened again after it was used
- **THEN** it says "Este enlace ya se usó o venció" and nothing changes on that device

#### Scenario: A guest
- **WHEN** Juli, a guest without an email, taps "Crear enlace"
- **THEN** she is asked to save her access with her email first
