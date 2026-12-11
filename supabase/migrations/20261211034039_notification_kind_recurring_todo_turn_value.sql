-- Issue #515 (DB-6, requirement #460 part B, «Avvisa chi è di turno»): the kind of the
-- notification «Cibo di Biscotto: tocca a te, alle 19:00». Only `alter type ... add value`
-- in this migration (LEZIONI): a value added with ADD VALUE cannot be used in the same
-- transaction, so the constraints and the functions that use it are in later migrations.
-- Values are only ever added, never renamed or removed.

alter type public.notification_kind add value if not exists 'recurring_todo_turn';
