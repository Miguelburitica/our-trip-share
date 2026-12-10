## 1. Device link

- [x] 1.1 Auth: `issueDeviceLink` (admin `generateLink` magiclink for the caller's verified email, user id checked) and `openDeviceLink` (`verifyOtp` with the token hash); verify against local Supabase (first use signs in, second use is rejected)
- [x] 1.2 Presentation: "Abrir en otro dispositivo" card (QR, Compartir, Copiar enlace, one-time warning) in Viaje and Mis viajes; `/d/[token]` with "Abrir aquí" that warns about offline expenses before replacing a session; verify in the browser (signed out, opened the link, landed on the trip; reuse refused)
