-- Temporary tool of the migrations of #706: adds the block that removes the detail from the
-- errors of class 23 to an existing plpgsql function, without changing anything else.
-- Dropped by 20261210075447_drop_errors_without_detail_tool.sql.
--
-- How: the current source of the function becomes a nested block of a new outermost block,
-- which only adds the handler of integrity_constraint_violation:
--
--   <compiler options, if any (#variable_conflict ...): they must stay first>
--   begin
--     <the current source: declare ... begin ... exception ... end>;
--   exception
--     when integrity_constraint_violation then
--       perform private.raise_without_detail(sqlstate, sqlerrm);
--   end;
--
-- The statements, their order, the variables and the handlers already in the function stay
-- exactly the same and run first (an inner handler still sees the original error, with its
-- constraint name). The definition is the one given by pg_get_functiondef(): signature,
-- defaults, return type, language, security definer, search_path and volatility stay the
-- same; create or replace keeps owner, grants and comment.
create or replace function private.add_errors_without_detail(p_function regprocedure)
returns void
language plpgsql
volatile
set search_path = ''
as $tool$
declare
  v_source text;
  v_head text;
  v_body text;
  v_new_source text;
  v_definition text;
  v_quoted text;
begin
  select p.prosrc
  into v_source
  from pg_catalog.pg_proc p
  join pg_catalog.pg_language l on l.oid = p.prolang
  where p.oid = p_function
    and l.lanname = 'plpgsql';

  if v_source is null then
    raise exception '% is not a plpgsql function', p_function;
  end if;
  if strpos(v_source, 'private.raise_without_detail') > 0 then
    raise exception '% already removes the detail', p_function;
  end if;

  -- Compiler options: only at the very start of the source.
  v_head := coalesce(substring(v_source from '^((?:\s*#[^\n]*\n)*)'), '');
  -- The source without the final semicolon and blanks: it must end with the END of its block.
  v_body := regexp_replace(substr(v_source, length(v_head) + 1), ';?\s*$', '');
  if v_body !~* '\mend$' then
    raise exception '% does not end with the end of a block', p_function;
  end if;

  v_new_source := v_head
    || E'\nbegin\n'
    || v_body
    || E';\nexception\n  when integrity_constraint_violation then\n'
    || E'    perform private.raise_without_detail(sqlstate, sqlerrm);\nend;\n';

  v_definition := pg_catalog.pg_get_functiondef(p_function);
  v_quoted := '$function$' || v_source || '$function$';
  if strpos(v_definition, v_quoted) = 0
     or strpos(substr(v_definition, strpos(v_definition, v_quoted) + 1), v_quoted) > 0 then
    raise exception 'unexpected definition of %', p_function;
  end if;

  execute replace(v_definition, v_quoted, '$function$' || v_new_source || '$function$');
end;
$tool$;

revoke all on function private.add_errors_without_detail(regprocedure) from public, anon, authenticated, service_role;
