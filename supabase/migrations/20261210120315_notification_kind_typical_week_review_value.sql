-- Issue #520 (DB-10, R7): typical_week_review, «A giugno ti chiediamo» (mn1-29). Created by
-- the job of 9:00 the day after the last day of school, for the households that put their
-- typical week in the calendar. Only the value here, in a migration of its own.

alter type public.notification_kind add value if not exists 'typical_week_review';
