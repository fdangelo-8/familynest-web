-- Issue #520 (DB-10 «Calendario scolastico e settimana tipo», plan #501, R1 and R5): the
-- types of the school calendar. Only the types here: the tables are in the
-- school_calendar_tables migration.
--
-- school_region: the 19 regions and the two autonomous provinces of Bolzano and Trento,
-- which have their own school calendars. One of 21 values: it never identifies the school
-- (privacy skill, answer 64).
--
-- school_closure_kind: «Scuola chiusa» (cc1-09).
--   all_day       «Tutto il giorno»: the only kind that makes a day without school
--   leaves_early  «Esce prima»: at at_time
--   enters_late   «Entra dopo»: at at_time
--
-- Stable keys (as today_tile, decision on #148): a value is never renamed nor removed; new
-- values are only added, in a migration of their own.

create type public.school_region as enum (
  'abruzzo',
  'basilicata',
  'calabria',
  'campania',
  'emilia_romagna',
  'friuli_venezia_giulia',
  'lazio',
  'liguria',
  'lombardia',
  'marche',
  'molise',
  'piemonte',
  'puglia',
  'sardegna',
  'sicilia',
  'toscana',
  'bolzano',
  'trento',
  'umbria',
  'valle_d_aosta',
  'veneto'
);

comment on type public.school_region is
  'Stable keys (#148): values are never renamed nor removed, only added in a migration of their own.';

create type public.school_closure_kind as enum (
  'all_day',
  'leaves_early',
  'enters_late'
);

comment on type public.school_closure_kind is
  'Stable keys (#148): values are never renamed nor removed, only added in a migration of their own.';
