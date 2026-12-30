-- Issue #1232 (from #147, CA-22): the first published versions of the legal documents, the
-- «versione di prova» of the privacy notice and of the terms of 29 December 2026 (testi
-- finali approved in #147, comment 8203270488, «Ultimo aggiornamento: 29 dicembre 2026»).
--
-- legal_document_versions was born empty (#513): without rows the consents are taken with
-- null versions. From this migration on, private.current_legal_version() gives these two
-- rows (the most recent with effective_from not after today in Europe/Rome), so:
-- - get_legal_versions() gives their ids to «Crea account» and to «Consensi»;
-- - the sign-up trigger, accept_required_consents(), set_consent() and
--   mark_privacy_version_read() write them in consent_records;
-- - null versions are refused from now on (22023, or no consent written at sign-up).
--
-- Identifier of the version: the table has `id uuid` (generated) and one row per document
-- and day (unique (document, effective_from)). The version «2026-12-29-prova» of the
-- requirement is the pair (document, effective_from = 2026-12-29); there is no text id.
--
-- notify_users = false: the adults who already accepted (with null versions) do not get the
-- sheet «L'informativa è cambiata». The launch version will be a new row with
-- notify_users = true.
--
-- Safe to run again: an existing row of the same document and day is left as it is
-- (on conflict do nothing). Only data: no table, column, policy or function changes. No
-- personal data. Runs as the owner of the table (the API roles cannot write it).

insert into public.legal_document_versions (document, effective_from, notify_users)
values
  ('privacy', date '2026-12-29', false),
  ('terms', date '2026-12-29', false)
on conflict on constraint legal_document_versions_document_effective_from_key do nothing;
