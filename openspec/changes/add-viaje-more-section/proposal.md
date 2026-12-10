## Why

Viaje had grown into a long list where la vaca, a feature few trips use, sat in the middle asking "¿Van a hacer vaca?" as if it were a step. People should see who is on the trip and how they get paid; everything else is occasional.

Bounded context: **presentation** only (Viaje screen). No domain, data or rule changes; la vaca keeps its rules from add-settle-up.

## What Changes

- Viaje shows, in order: the trip link, Personas (with "+ Agregar persona"), Cómo te pagan only while the member has none saved, and one collapsed "Más…" card.
- "Más…" holds Cómo te pagan (once one is saved; `viaje#pagos` opens it there), Herramientas (Gastos, Fotos, Itinerario), Avisos en este teléfono, Abrir en otro dispositivo, Idioma and La vaca.
- La vaca's intro starts with "Opcional." Inicio, Cuentas and quick add only mention la vaca once a trip has one, as before.

## Impact

- `src/app/[lang]/t/[tripId]/viaje/page.tsx`, settings copy (ES/EN).
