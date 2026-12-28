-- Issue #1105 (richiesta-db of A20 #553, CA-S14b): the step after the confirmation of the
-- address, kept on the server.
--
-- public.after_confirm_step is what the RPCs of the next migrations return for the current
-- account:
-- - 'none':     nothing to do (every existing account, Apple and Google accounts, and any
--               account once the step is finished);
-- - 'password': the address of an account with mail and password has just been confirmed:
--               the password has to be chosen first;
-- - 'consents': the password is chosen: name and consents are next.
-- Only 'password' and 'consents' are ever stored (private.after_confirm_steps); 'none' is
-- the absence of a row. Values are only added, never renamed or removed.

create type public.after_confirm_step as enum ('none', 'password', 'consents');
