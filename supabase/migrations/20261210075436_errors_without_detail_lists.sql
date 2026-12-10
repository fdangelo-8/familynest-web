-- Errors without personal data in the detail (#706): shopping list, to-dos and deadlines.
-- Every function writes as the owner (security definer); see
-- 20261210075426_raise_without_detail.sql.
-- Signatures, grants and behaviour unchanged: only the handler of class 23 is added.
-- private.purge_removed_shopping_items() is in sql: rewritten in plpgsql in
-- 20261210075445_errors_without_detail_sql_functions_and_jobs.sql.

-- Shopping list (name and quantity of the things; name of the household).
select private.add_errors_without_detail('public.add_shopping_items(jsonb,uuid[])'::regprocedure);
select private.add_errors_without_detail('public.restore_shopping_items(uuid[])'::regprocedure);
select private.add_errors_without_detail('public.clear_checked_shopping_items(uuid[])'::regprocedure);
select private.add_errors_without_detail('public.clear_shopping_list()'::regprocedure);
select private.add_errors_without_detail('public.complete_starter_list()'::regprocedure);
select private.add_errors_without_detail('public.claim_shop_link_read()'::regprocedure);
select private.add_errors_without_detail('public.run_shopping_purge(uuid,timestamp with time zone)'::regprocedure);
select private.add_errors_without_detail('private.shopping_item_assignees_touch_item()'::regprocedure);
select private.add_errors_without_detail('private.shopping_items_record_addition()'::regprocedure);
select private.add_errors_without_detail('private.shopping_items_record_first_item()'::regprocedure);

-- To-dos and deadlines (title and note).
select private.add_errors_without_detail('private.todos_before_write_trusted()'::regprocedure);
select private.add_errors_without_detail('private.todos_sync_assignees()'::regprocedure);
select private.add_errors_without_detail('private.todo_assignees_sync_todo()'::regprocedure);
select private.add_errors_without_detail('private.deadlines_before_write_trusted()'::regprocedure);
select private.add_errors_without_detail('private.deadlines_sync_assignees()'::regprocedure);
select private.add_errors_without_detail('private.deadline_assignees_sync_deadline()'::regprocedure);
select private.add_errors_without_detail('public.complete_deadline(uuid,date)'::regprocedure);
