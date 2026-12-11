-- Issue #527 (DB-17 «Documenti», plan #501; page B17 #380; design
-- docs/design/telefono/funzioni-fase-c/cc1-24 … cc1-28, componenti/ap1-01, ap1-02 and
-- docs/design/computer/contatti-documenti-conti-luoghi-p12-16): the types of the documents of
-- the household.
--
-- Enum values are only ever added, never renamed or removed (DATABASE.md). A new value goes
-- in a migration of its own (`alter type ... add value`), never in the same migration that
-- uses it.

-- «Argomento»: the fixed topics of the design (no folders of one's own, #380). Only the six
-- drawn by Fable (ap1-01 and the computer page 15); no «Altro» and never a topic for identity
-- or health documents (D1, privacy skill). Decision (modifiable by Francesco): no «Altro»,
-- because a value can be added later but never removed.
--   home       «Casa» (contracts, condominium)
--   car        «Auto»
--   school     «Scuola» (circulars, forms)
--   pets       «Animali»
--   warranties «Garanzie e istruzioni»
--   bills      «Bollette»
create type public.document_topic as enum ('home', 'car', 'school', 'pets', 'warranties', 'bills');

-- The life of a document:
--   uploading the row is reserved (its bytes count in the space of the household) and only its
--             author can upload the file, for one hour (start_document_upload());
--   ready     the file is there and matches the row (finish_document_upload()): the adults see it.
create type public.document_status as enum ('uploading', 'ready');
