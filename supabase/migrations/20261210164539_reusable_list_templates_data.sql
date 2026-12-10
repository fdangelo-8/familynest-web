-- Issue #523 (DB-13 «Liste da riusare», R2): the six ready lists of «Oppure parti da una
-- pronta» (ls1-04), in their order. Only the names and the icons: their things are not
-- approved yet (question 3), so reusable_list_template_items stays empty. They come in a PR
-- `db/*` of their own, approved by Francesco, without medicines or any health item (D1).
-- Until then the page does not show «Oppure parti da una pronta».
-- Idempotent: a key already there is left as it is.

insert into public.reusable_list_templates (key, name, icon, position)
values
  ('swim', 'Piscina', 'swim', 1),
  ('beach', 'Mare', 'beach', 2),
  ('backpack', 'Zaino', 'backpack', 3),
  ('mountain', 'Montagna', 'mountain', 4),
  ('camping', 'Campeggio', 'camping', 5),
  ('travel', 'Viaggio', 'travel', 6)
on conflict (key) do nothing;
