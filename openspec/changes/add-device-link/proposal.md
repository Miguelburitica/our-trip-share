## Why

The same person uses Our Share on the phone during the trip and on the computer to review the accounts. Signing in on the second device meant typing the email and waiting for a 6-digit code, which with the default Supabase mailer is slow or doesn't arrive.

Bounded context: **trip-membership** (access to a principal's trips). The work lives in the composition root's auth (`src/composition/auth.ts`) and presentation; no aggregate changes.

## What Changes

- Viaje › Más… and Mis viajes get "Abrir en otro dispositivo": "Crear enlace" shows a QR (computer → phone) plus Compartir / Copiar enlace (phone → computer).
- The link carries a Supabase magic-link token hash, generated on the server for the signed-in account and never emailed. It works once and expires with the email OTP (1 hour).
- `/d/[token]` asks "Abrir aquí"; only that tap spends the token, so chat link previews can't burn it. On success the device has the account's session and lands on the trip it came from.
- Guests (no email) are asked to save their access first.

## Impact

- `issueDeviceLink` / `openDeviceLink` in auth, `src/app/device` (actions, card), `src/app/[lang]/d/[token]`, device copy (ES/EN).
