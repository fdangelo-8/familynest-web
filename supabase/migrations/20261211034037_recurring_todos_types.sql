-- Issue #515 (DB-6 «Animali parte B: cose di ogni giorno a turno», requirement #460 part B):
-- the types of the things to do that repeat, done in turns («Cibo di Biscotto», «Passeggiata
-- della sera»).
--
-- Enum values are only ever added, never renamed or removed (DATABASE.md). A new value goes
-- in a migration of its own (`alter type ... add value`), never in the same migration that
-- uses it.

-- «Si ripete» of a thing of every day. «Mai» is not a value: a thing that does not repeat is
-- an ordinary row of public.todos, as today.
--   daily    «Ogni giorno» (the seven days)
--   weekdays «Giorni scelti» (at least one day of the week)
create type public.recurring_todo_repeat as enum ('daily', 'weekdays');

-- «Quando».
--   anytime «In qualsiasi momento» (no time: last in the order, no reminder)
--   morning «Mattina» (08:00 for the order and the reminder)
--   evening «Sera» (19:00 for the order and the reminder)
--   at      «Alle hh:mm» (a time in steps of 5 minutes)
create type public.recurring_todo_time as enum ('anytime', 'morning', 'evening', 'at');

-- «Come si alterna».
--   rotation «A turno»: the people in order, one day of the repetition each
--   weekday  «Per giorno della settimana»: one person for each day of the repetition
--   anyone   «Chi è libero»: nobody in particular
create type public.recurring_todo_rotation as enum ('rotation', 'weekday', 'anyone');
