-- Errors without personal data in the detail (#706): households, members, invitations,
-- profiles, consents, account deletion and data exports, Today. Every function writes as
-- the owner (security definer); see 20261210075426_raise_without_detail.sql.
-- Signatures, grants and behaviour unchanged: only the handler of class 23 is added.

-- Households, members and invitations (name and birth date of adults, children and pets;
-- message and secret token of the invitations).
select private.add_errors_without_detail('public.create_household(text,public.household_type,text,public.member_color)'::regprocedure);
select private.add_errors_without_detail('public.add_household_member(text,public.member_kind,public.member_color,date,public.pet_species)'::regprocedure);
select private.add_errors_without_detail('public.household_members_enforce_limit()'::regprocedure);
select private.add_errors_without_detail('public.household_members_after_delete()'::regprocedure);
select private.add_errors_without_detail('private.household_members_couple_after_delete()'::regprocedure);
select private.add_errors_without_detail('public.invite_adult(text,public.member_color)'::regprocedure);
select private.add_errors_without_detail('public.accept_invitation_with_color(text,public.member_color)'::regprocedure);
select private.add_errors_without_detail('public.renew_invitation(uuid)'::regprocedure);
select private.add_errors_without_detail('public.record_invitation_mail(uuid)'::regprocedure);
select private.add_errors_without_detail('public.complete_join_step(public.join_step)'::regprocedure);

-- Profiles and registration (display name from the metadata of auth.users).
select private.add_errors_without_detail('public.handle_new_user()'::regprocedure);
select private.add_errors_without_detail('private.profiles_set_password_changed_at()'::regprocedure);
select private.add_errors_without_detail('public.mark_password_changed()'::regprocedure);
select private.add_errors_without_detail('public.mark_morning_digest_intro_seen()'::regprocedure);

-- Consents.
select private.add_errors_without_detail('private.record_signup_consents()'::regprocedure);
select private.add_errors_without_detail('public.accept_required_consents(uuid,uuid,boolean)'::regprocedure);
select private.add_errors_without_detail('public.set_consent(public.consent_kind,boolean,public.consent_source)'::regprocedure);
select private.add_errors_without_detail('public.mark_privacy_version_read(uuid)'::regprocedure);

-- Account deletion and data exports (email of the deletion mails).
select private.add_errors_without_detail('public.request_account_deletion(boolean)'::regprocedure);
select private.add_errors_without_detail('public.delete_own_account(boolean)'::regprocedure);
select private.add_errors_without_detail('public.take_account_deletion_mails(integer)'::regprocedure);
select private.add_errors_without_detail('public.run_account_job(public.account_job,timestamp with time zone)'::regprocedure);
select private.add_errors_without_detail('public.start_data_export()'::regprocedure);
select private.add_errors_without_detail('public.finish_data_export(uuid,bigint)'::regprocedure);
select private.add_errors_without_detail('public.fail_data_export(uuid)'::regprocedure);
select private.add_errors_without_detail('public.forget_data_export(uuid)'::regprocedure);
select private.add_errors_without_detail('private.data_exports_keep_leftover_file()'::regprocedure);

-- Today.
select private.add_errors_without_detail('public.set_today_layout(public.today_tile[],public.today_tile_size[])'::regprocedure);
select private.add_errors_without_detail('public.dismiss_today_card(public.today_card,date,uuid,uuid,uuid,uuid,uuid)'::regprocedure);
