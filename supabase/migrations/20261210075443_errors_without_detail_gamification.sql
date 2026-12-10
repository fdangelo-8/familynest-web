-- Errors without personal data in the detail (#706): gamification (DB-22, #708): thanks,
-- milestones, challenges, balance, resolutions and habits. Every function writes as the
-- owner (security definer); see 20261210075426_raise_without_detail.sql.
-- Signatures, grants and behaviour unchanged: only the handler of class 23 is added.

select private.add_errors_without_detail('private.households_create_tally()'::regprocedure);
select private.add_errors_without_detail('private.household_tallies_milestones()'::regprocedure);
select private.add_errors_without_detail('private.shopping_items_after_update_gamification()'::regprocedure);
select private.add_errors_without_detail('private.todos_after_update_gamification()'::regprocedure);
select private.add_errors_without_detail('public.give_thanks(uuid)'::regprocedure);
select private.add_errors_without_detail('public.dismiss_thanks(uuid)'::regprocedure);
select private.add_errors_without_detail('public.propose_challenge(text,text,text,date,smallint,uuid[])'::regprocedure);
select private.add_errors_without_detail('public.respond_challenge(uuid,boolean)'::regprocedure);
select private.add_errors_without_detail('public.record_challenge_step(uuid,uuid)'::regprocedure);
select private.add_errors_without_detail('public.answer_balance(boolean)'::regprocedure);
select private.add_errors_without_detail('public.set_balance_area_owners(public.balance_area,uuid[])'::regprocedure);
select private.add_errors_without_detail('public.turn_off_balance()'::regprocedure);
select private.add_errors_without_detail('public.save_household_resolutions(smallint,text[],text[])'::regprocedure);
select private.add_errors_without_detail('public.run_gamification_job(uuid,timestamp with time zone)'::regprocedure);
