-- Receipts ("soporte") may also be PDFs: hotel, airline and electronic invoices (DIAN) arrive that way.
-- The server checks the "%PDF-" signature before uploading; the bucket only allows the type.
update storage.buckets
   set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
 where id = 'receipts';
