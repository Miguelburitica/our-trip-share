## Why

Many receipts never exist as paper: hotels, airlines, Airbnb and Colombian electronic invoices (factura electrónica DIAN) arrive as PDF attachments. Today "Foto de la factura" only takes images, so people screenshot the PDF or leave the expense without proof.

Bounded context: **expense-ledger** (receipt capture). No change to trip-membership or settlement.

## What Changes

- A receipt ("soporte") MAY be a PDF as well as a JPEG, PNG or WebP image, with the same 4 MB limit.
- The server SHALL check that a file declared as PDF really starts with the PDF signature; the browser's claimed type is not trusted.
- PDFs are stored as uploaded (no image compression); images keep the WebP downscale.
- When a reader is configured, a PDF is read like a photo to pre-fill amount, merchant and category.
- Quick add's button becomes "Foto o PDF de la factura" and its picker offers files as well as camera and gallery. Offline, the PDF is kept on the phone and uploaded with the expense, like photos.
- "Ver factura" opens the PDF in the browser through the same short-lived link.

## Impact

- Domain `receipt.ts` (media types, signature check), use case `storeReceipt` (compress only images), Supabase receipt store (`.pdf` paths), OpenRouter reader (file part for PDFs), quick add, migration allowing `application/pdf` in the `receipts` bucket.
