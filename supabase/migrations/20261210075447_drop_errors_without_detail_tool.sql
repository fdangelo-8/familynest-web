-- The temporary tool of the migrations of #706 is no longer needed: a new function adds the
-- handler of class 23 in its own source (see 20261210075426_raise_without_detail.sql).
drop function private.add_errors_without_detail(regprocedure);
