-- The job «storage-cleanup» (issue #764, part 3, CA-11): every 15 minutes, 5 minutes after
-- «documents-jobs», it asks the route POST /api/storage-cleanup to remove from Storage the
-- files without a row. The address and the bearer secret are only in the Vault; without them
-- the job does nothing and raises no error. The values created here are placeholders of the
-- test, never real secrets, and everything is rolled back at the end.
begin;
create extension if not exists pgtap with schema extensions;

select plan(22);

-- Start from a Vault without the two names, whatever the local database holds.
delete from vault.secrets s where s.name in ('storage_cleanup_url', 'storage_cleanup_secret');

create temporary table queue_before on commit drop as
select coalesce(max(q.id), 0) as last_id from net.http_request_queue q;

-- ---------------------------------------------------------------------------
-- The function and its privileges
-- ---------------------------------------------------------------------------
select has_function(
  'private', 'run_scheduled_storage_cleanup', array[]::text[],
  'private.run_scheduled_storage_cleanup() exists'
);
select ok(
  (select not p.prosecdef and p.proconfig @> array['search_path=""']
   from pg_proc p where p.oid = 'private.run_scheduled_storage_cleanup()'::regprocedure),
  'it runs as the role of the job (not security definer), with an empty search_path'
);
select ok(
  not has_function_privilege('anon', 'private.run_scheduled_storage_cleanup()', 'execute')
  and not has_function_privilege('authenticated', 'private.run_scheduled_storage_cleanup()', 'execute')
  and not has_function_privilege('service_role', 'private.run_scheduled_storage_cleanup()', 'execute')
  and not has_function_privilege('public', 'private.run_scheduled_storage_cleanup()', 'execute'),
  'no API role (nor public) can execute it'
);

-- ---------------------------------------------------------------------------
-- CA-11: the job, with the right schedule
-- ---------------------------------------------------------------------------
select results_eq(
  $$ select j.schedule, j.command, j.active from cron.job j where j.jobname = 'storage-cleanup' $$,
  $$ values ('5-59/15 * * * *'::text, 'select private.run_scheduled_storage_cleanup();'::text, true) $$,
  'CA-11: the job storage-cleanup runs at 5, 20, 35 and 50 of every hour'
);
select is(
  (select j.username::text from cron.job j where j.jobname = 'storage-cleanup'),
  'postgres',
  'the job runs as postgres, owner of the function'
);

-- ---------------------------------------------------------------------------
-- CA-11: without the secrets of the Vault, no error and no request
-- ---------------------------------------------------------------------------
select lives_ok(
  (select j.command from cron.job j where j.jobname = 'storage-cleanup'),
  'CA-11: the command of the job runs without error when the Vault has neither name'
);
select is(private.run_scheduled_storage_cleanup(), false, 'without the two secrets nothing is called');
select is(
  (select count(*)::integer from net.http_request_queue q where q.id > (select b.last_id from queue_before b)),
  0,
  'CA-11: no request in net.http_request_queue'
);

select lives_ok(
  $$ select vault.create_secret('http://127.0.0.1:9/storage-cleanup-test', 'storage_cleanup_url') $$,
  'only the address is in the Vault'
);
select is(private.run_scheduled_storage_cleanup(), false, 'with only the address nothing is called');

select lives_ok(
  $$ select vault.create_secret('   ', 'storage_cleanup_secret') $$,
  'the secret is in the Vault but blank'
);
select is(private.run_scheduled_storage_cleanup(), false, 'with a blank secret nothing is called');
select is(
  (select count(*)::integer from net.http_request_queue q where q.id > (select b.last_id from queue_before b)),
  0,
  'still no request in net.http_request_queue'
);

delete from vault.secrets s where s.name in ('storage_cleanup_url', 'storage_cleanup_secret');
select vault.create_secret('pgtap-placeholder-not-a-secret-764', 'storage_cleanup_secret');
select is(private.run_scheduled_storage_cleanup(), false, 'with only the secret nothing is called');
select is(
  (select count(*)::integer from net.http_request_queue q where q.id > (select b.last_id from queue_before b)),
  0,
  'no request without the address'
);

-- ---------------------------------------------------------------------------
-- With both secrets: one POST to the route, with the bearer of the Vault and no data
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ select vault.create_secret('http://127.0.0.1:9/storage-cleanup-test', 'storage_cleanup_url') $$,
  'the address and the secret are in the Vault'
);
select is(private.run_scheduled_storage_cleanup(), true, 'with both secrets the route is called');
select results_eq(
  $$ select q.method::text, q.url, q.headers ->> 'Authorization', q.headers ->> 'Content-Type',
            convert_from(q.body, 'UTF8')::jsonb, q.timeout_milliseconds
     from net.http_request_queue q where q.id > (select b.last_id from queue_before b) $$,
  $$ values ('POST'::text, 'http://127.0.0.1:9/storage-cleanup-test'::text,
             'Bearer pgtap-placeholder-not-a-secret-764'::text, 'application/json'::text,
             '{}'::jsonb, 10000) $$,
  'one POST to the address of the Vault, with its secret as bearer token and an empty body'
);

-- ---------------------------------------------------------------------------
-- No secret in clear: not in the job, not in the function
-- ---------------------------------------------------------------------------
select ok(
  (select strpos(j.command, 'pgtap-placeholder') = 0 and strpos(j.command, 'Bearer') = 0
          and j.command !~* 'https?://'
   from cron.job j where j.jobname = 'storage-cleanup'),
  'the command of the job holds no address and no secret'
);
select ok(
  (select p.prosrc !~* 'https?://' and strpos(p.prosrc, 'pgtap-placeholder') = 0
   from pg_proc p where p.oid = 'private.run_scheduled_storage_cleanup()'::regprocedure),
  'the source of the function holds no address and no secret: it reads them from the Vault'
);

-- ---------------------------------------------------------------------------
-- The API roles cannot run it
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select private.run_scheduled_storage_cleanup() $$,
  '42501', null,
  'an authenticated user cannot call the route through the job'
);
reset role;

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok(
  $$ select private.run_scheduled_storage_cleanup() $$,
  '42501', null,
  'anon cannot call the route through the job'
);
reset role;

select * from finish();
rollback;
