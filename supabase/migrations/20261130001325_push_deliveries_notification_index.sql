-- Performance advisors of Supabase (unindexed_foreign_keys): the one foreign key without a
-- usable index.
--
-- private.push_deliveries_notification_fkey (notification_id, recipient_member_id,
-- household_id) → public.notifications, on delete cascade. The only index on
-- notification_id was the unique one with `where kind = 'single'`: the planner cannot use
-- it for the lookup of the cascade (`notification_id = $1`), because it does not prove
-- the kind from the check constraint. So every notification deleted (by the purge of the
-- notifications, by a member or a household that goes) read every delivery of the
-- household. This index serves that lookup; the unique one stays as it is.
--
-- The other 55 foreign keys of the report already have an index whose first column is
-- the first column of the key (member_id, event_id, wishlist_id, …), or a partial one
-- with `where <column> is not null`, which the lookup can use: the advisor reports them
-- only because it wants the very same columns in the very same order. household_id, the
-- second column of those keys, adds nothing (the first column already decides the
-- household). No index is dropped: the warnings unused_index come from a young database
-- with little traffic.

create index if not exists push_deliveries_notification_id_idx
  on private.push_deliveries (notification_id)
  where notification_id is not null;
