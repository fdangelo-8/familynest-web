-- Issue #522 (DB-12 «Turni», R6): ride_assigned, «A Laura arriva un avviso» (computer 09).
-- Created when an adult chooses another adult with an account for one occurrence only
-- (set_occurrence_ride). Only the value here, in a migration of its own (a value added with
-- ADD VALUE cannot be used in the transaction that adds it): the constraints and the
-- functions that use it come in the next migrations.

alter type public.notification_kind add value if not exists 'ride_assigned';
