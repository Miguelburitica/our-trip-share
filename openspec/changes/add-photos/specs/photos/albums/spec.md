## Purpose

Shared photo albums of a trip, on whatever service the group already uses.

## ADDED Requirements

### Requirement: Album links
A trip SHALL keep up to 10 links to shared albums. Only https links SHALL be accepted. The service SHALL be recognized from the link (Google Fotos, iCloud, Amazon Photos, Dropbox, OneDrive, Flickr, Lightroom) or shown as a generic album. The same link SHALL NOT be added twice.

#### Scenario: Pasting a Google Fotos link
- **WHEN** Leo pastes "photos.app.goo.gl/AbC123" in Fotos
- **THEN** the trip lists "Google Fotos · lo agregó Leo" with "Abrir álbum" and "Compartir", and the rest of the group gets "Leo agregó un álbum (Google Fotos). Sube ahí tus fotos del viaje."

### Requirement: Who can change albums
Any member SHALL be able to add an album. Only whoever added it or an organizer SHALL be able to remove it. Removing it SHALL NOT touch the album on its service.

#### Scenario: Someone else's album
- **WHEN** Juli tries to remove the album Leo added
- **THEN** it is refused, while Ana (organizer) can remove it
