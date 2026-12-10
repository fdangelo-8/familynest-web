-- Errors without personal data in the detail (#706): events, places, teachers of the
-- children, linked calendars and their synchronisation. Every function writes as the owner
-- (security definer); see 20261210075426_raise_without_detail.sql.
-- Signatures, grants and behaviour unchanged: only the handler of class 23 is added.
-- private.mark_imported_visibility_overridden() and private.queue_sent_event_update() are in
-- sql: rewritten in plpgsql in 20261210075445_errors_without_detail_sql_functions_and_jobs.sql.

-- Events and their exceptions (title, location and notes, also of «Solo io» events).
select private.add_errors_without_detail('private.split_event_series(uuid,date)'::regprocedure);
select private.add_errors_without_detail('private.event_exceptions_before_write_trusted()'::regprocedure);
select private.add_errors_without_detail('private.event_exceptions_notify_time_change()'::regprocedure);
select private.add_errors_without_detail('private.event_exceptions_queue_sent_update()'::regprocedure);
select private.add_errors_without_detail('private.events_link_place()'::regprocedure);
select private.add_errors_without_detail('private.events_notify_time_change()'::regprocedure);
select private.add_errors_without_detail('private.events_queue_sent_delete()'::regprocedure);
select private.add_errors_without_detail('private.events_queue_sent_update()'::regprocedure);
select private.add_errors_without_detail('public.request_ride(uuid,date,public.ride_leg,uuid)'::regprocedure);
select private.add_errors_without_detail('public.set_event_also_on(uuid,boolean)'::regprocedure);

-- Places (name and address) and teachers of the children (name, phone, email, note).
select private.add_errors_without_detail('private.places_before_write()'::regprocedure);
select private.add_errors_without_detail('private.places_after_update_name()'::regprocedure);
select private.add_errors_without_detail('private.contacts_before_write()'::regprocedure);
select private.add_errors_without_detail('private.write_child_teacher(text,uuid,uuid,smallint,text,text,text)'::regprocedure);

-- Linked calendars (email, account and calendar ids of the provider, credentials) and the
-- events imported from them.
select private.add_errors_without_detail('public.save_calendar_account(uuid,public.calendar_provider,text,text,text,boolean)'::regprocedure);
select private.add_errors_without_detail('public.update_calendar_account_credentials(uuid,text,text)'::regprocedure);
select private.add_errors_without_detail('public.record_calendar_sync_result(uuid,public.calendar_sync_outcome,timestamp with time zone)'::regprocedure);
select private.add_errors_without_detail('private.calendar_accounts_after_delete()'::regprocedure);
select private.add_errors_without_detail('public.save_external_calendars(uuid,jsonb)'::regprocedure);
select private.add_errors_without_detail('public.set_new_events_calendar(uuid)'::regprocedure);
select private.add_errors_without_detail('public.mark_external_calendar_failing(uuid,timestamp with time zone)'::regprocedure);
select private.add_errors_without_detail('private.external_calendars_after_write()'::regprocedure);
select private.add_errors_without_detail('private.record_calendar_join_step()'::regprocedure);
select private.add_errors_without_detail('public.sync_external_calendar_events(uuid,jsonb,boolean,text,timestamp with time zone)'::regprocedure);
select private.add_errors_without_detail('public.claim_calendar_outbox_items(integer,boolean,uuid,timestamp with time zone)'::regprocedure);
select private.add_errors_without_detail('public.complete_calendar_outbox_item(uuid,text,text,uuid)'::regprocedure);
select private.add_errors_without_detail('public.fail_calendar_outbox_item(uuid,timestamp with time zone,uuid)'::regprocedure);
