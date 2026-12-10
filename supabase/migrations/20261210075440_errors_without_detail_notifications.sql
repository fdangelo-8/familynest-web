-- Errors without personal data in the detail (#706): notifications and push (endpoint and
-- token of the devices). Every function writes as the owner (security definer); see
-- 20261210075426_raise_without_detail.sql.
-- Signatures, grants and behaviour unchanged: only the handler of class 23 is added.

select private.add_errors_without_detail('public.mark_notifications_read(uuid[])'::regprocedure);
select private.add_errors_without_detail('public.run_notification_job(public.notification_job,uuid,timestamp with time zone)'::regprocedure);
select private.add_errors_without_detail('private.notifications_schedule_push()'::regprocedure);
select private.add_errors_without_detail('private.todo_assignees_notify()'::regprocedure);
select private.add_errors_without_detail('public.register_push_subscription(public.push_platform,text,text,text,text)'::regprocedure);
select private.add_errors_without_detail('public.claim_push_deliveries(integer,timestamp with time zone)'::regprocedure);
select private.add_errors_without_detail('public.complete_push_delivery(uuid,uuid)'::regprocedure);
select private.add_errors_without_detail('public.fail_push_delivery(uuid,uuid,timestamp with time zone)'::regprocedure);
select private.add_errors_without_detail('public.get_push_content(uuid,uuid)'::regprocedure);
