## 1. PDF receipts

- [x] 1.1 Domain: `application/pdf` in `RECEIPT_MEDIA_TYPES`, PDF signature check in `assertReceiptImage`; verify with Vitest
- [x] 1.2 Application: compress only images in `storeReceipt`; verify with Vitest (a PDF is stored byte for byte)
- [x] 1.3 Infrastructure: `.pdf` paths in the Supabase store, migration allowing `application/pdf` in `receipts`, OpenRouter reader sends PDFs as a file part; verify with Vitest and `npx supabase db reset`
- [x] 1.4 UI: "Foto o PDF de la factura", picker accepts PDFs, no canvas shrink for PDFs, offline queue keeps them; verify in the browser (attach a PDF, save, "Ver factura" opens it)
