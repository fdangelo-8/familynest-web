-- Issue #869 (DB-8 #517, for A23 #556 «Link scaduto» and A22 #555 R1): the new values of
-- two enumerated types. Only `alter type ... add value` in this migration (LEZIONI: a new
-- value is never used in the migration that adds it).
--
-- - invitation_preview_status 'expired': public.invitation_preview() answers 'expired' for a
--   pending invitation whose 7 days are over, of an adult still without an account, when
--   who invited is still an adult with an account of the household. With 'expired' the row
--   carries only the name of who invited (invitation_link_functions migration).
-- - notification_kind 'invitation_link_requested': «Chi hai invitato chiede un link nuovo»,
--   written only by public.request_invitation_link() for who invited.
alter type public.invitation_preview_status add value if not exists 'expired';
alter type public.notification_kind add value if not exists 'invitation_link_requested';
