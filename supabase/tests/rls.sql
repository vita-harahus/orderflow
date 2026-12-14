-- Row Level Security checks for the three roles. Each block runs as that person
-- (role "authenticated" + their user id, like a request from the browser).
-- A failed check raises an error and stops the run.
\set ON_ERROR_STOP on
\set QUIET on
\o /dev/null

create or replace function pg_temp.login(email text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', (select id::text from auth.users u where u.email = login.email), false);
  set role authenticated;
end $$;

create or replace function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAIL: %', what; end if;
  raise notice 'PASS: %', what;
end $$;

-- Rows changed by a statement.
create or replace function pg_temp.affected(stmt text) returns int language plpgsql as $$
declare n int;
begin
  execute stmt;
  get diagnostics n = row_count;
  return n;
end $$;

-- Expect a statement to be refused.
create or replace function pg_temp.refused(stmt text, what text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when insufficient_privilege or raise_exception then
    raise notice 'PASS: % (refused)', what;
    return;
  end;
  raise exception 'FAIL: % was allowed', what;
end $$;

-- ── Anonymous visitors see nothing ──
set role anon;
select pg_temp.check((select count(*) from orders) = 0, 'anonymous sees no orders');
select pg_temp.check((select count(*) from customers) = 0, 'anonymous sees no customers');
reset role;

-- ── Owner ──
select pg_temp.login('owner@orderflow.demo');
select pg_temp.check((select count(*) from orders) = 72, 'owner sees all 72 orders');
select pg_temp.check((select count(*) from customers) = 16, 'owner sees all 16 customers');
reset role;

-- ── Sales (Daniel) ──
select pg_temp.login('sales@orderflow.demo');
select pg_temp.check((select count(*) from customers) between 1 and 15, 'sales sees only some customers');
select pg_temp.check(not exists (select 1 from customers where owner_id <> auth.uid()), 'sales sees only own customers');
select pg_temp.check((select count(*) from orders) between 1 and 71, 'sales sees only some orders');
select pg_temp.check(not exists (
  select 1 from orders o where o.created_by <> auth.uid() and o.assignee_id is distinct from auth.uid()
    and not exists (select 1 from customers c where c.id = o.customer_id and c.owner_id = auth.uid())
), 'every order sales sees is theirs');
select pg_temp.check((select count(*) from order_items i where not exists (select 1 from orders o where o.id = i.order_id)) = 0,
  'sales sees no lines of hidden orders');
select pg_temp.refused($$ update profiles set role = 'owner' where email = 'sales@orderflow.demo' $$, 'sales makes themselves owner');
select pg_temp.refused($$ insert into products (sku, name, price) values ('X-1', 'Free bolts', 0) $$, 'sales adds a product');
select pg_temp.refused($$ insert into orders (customer_id, due_date, created_by) select id, current_date, auth.uid() from customers limit 1 $$,
  'sales inserts an order around create_order()');
select pg_temp.refused($$ insert into order_events (order_id, user_id, from_status, to_status) select id, auth.uid(), 'new', 'done' from orders limit 1 $$,
  'sales forges a status history row');
select pg_temp.refused($$ update orders set status = 'done' where status = 'new' $$, 'sales jumps an order from new to done');
select pg_temp.refused($$ select create_order((select id from customers where owner_id <> auth.uid() limit 1), current_date, null, '', 'manual',
  '[{"product_id":"00000000-0000-4000-8002-000000000001","qty":1,"price":1}]'::jsonb) $$, 'sales creates an order for another rep''s customer');
select pg_temp.refused($$ select create_order((select id from customers limit 1), current_date, null, '', 'manual',
  '[{"product_id":"00000000-0000-4000-8002-000000000001","qty":1,"price":1}]'::jsonb, 'done') $$, 'sales creates an order already "done"');
-- Updating an order sales cannot see changes nothing (no error, zero rows).
select pg_temp.check(pg_temp.affected($$ update orders set notes = 'x' where status = 'done' and created_by <> auth.uid() $$) = 0,
  'sales cannot touch other reps'' orders');

-- Sales confirms one of their new orders: allowed, and history is written by the database.
create temp table t_new as select id from orders where status = 'new' limit 1;
select set_order_status((select id from t_new), 'confirmed');
select pg_temp.check(exists (select 1 from order_events e where e.order_id = (select id from t_new)
  and e.from_status = 'new' and e.to_status = 'confirmed' and e.user_id = auth.uid()), 'confirming writes a history row');
select pg_temp.check(pg_temp.affected($$ update order_events set note = 'edited' $$) = 0, 'sales cannot edit history');
select pg_temp.check(pg_temp.affected($$ delete from order_events $$) = 0, 'sales cannot delete history');

-- create_order works for their own customer and logs creation.
create temp table t_created as select create_order((select id from customers limit 1), current_date + 7, null, 'test', 'manual',
  '[{"product_id":"00000000-0000-4000-8002-000000000001","qty":100,"price":0.42}]'::jsonb) as id;
select pg_temp.check((select total from orders where id = (select id from t_created)) = 42.00, 'create_order computes the total');
select pg_temp.check((select status from orders where id = (select id from t_created)) = 'new', 'new order starts at "new"');
reset role;

-- ── Warehouse (Tom) ──
select pg_temp.login('warehouse@orderflow.demo');
select pg_temp.check((select count(*) from orders) > 0, 'warehouse sees some orders');
select pg_temp.check(not exists (select 1 from orders where status not in ('picking', 'shipped')), 'warehouse sees only picking and shipped');
select pg_temp.check(not exists (select 1 from customers c where not exists (
  select 1 from orders o where o.customer_id = c.id)), 'warehouse sees only customers it is packing for');
select pg_temp.refused($$ select create_order((select id from customers limit 1), current_date, null, '', 'manual',
  '[{"product_id":"00000000-0000-4000-8002-000000000001","qty":1,"price":1}]'::jsonb) $$, 'warehouse creates an order');
create temp table t_pick as select id from orders where status = 'picking' limit 1;
select pg_temp.refused($$ select set_order_status((select id from t_pick), 'confirmed') $$, 'warehouse moves an order back');
select pg_temp.refused($$ select set_order_status((select id from orders where status = 'new' limit 1), 'confirmed') $$, 'warehouse moves an order it cannot see');
select pg_temp.refused($$ update orders set due_date = due_date + 30 where id = (select id from t_pick) $$, 'warehouse changes a due date');
select set_order_status((select id from t_pick), 'shipped');
select set_order_status((select id from t_pick), 'done', 'Signed for by site manager');
select pg_temp.check(not exists (select 1 from orders where id = (select id from t_pick)), 'delivered order leaves the warehouse view');
reset role;

-- ── Owner again: can step back one stage, not two; history has every move ──
select pg_temp.login('owner@orderflow.demo');
select pg_temp.check((select array_agg(to_status order by created_at) from order_events
  where order_id = (select id from t_pick) and to_status is not null and from_status is not null) @> array['shipped', 'done']::order_status[],
  'history shows shipped and done by the warehouse');
select pg_temp.check((select note from order_events where order_id = (select id from t_pick) and to_status = 'done') = 'Signed for by site manager',
  'the note given with a move lands in history');
select pg_temp.refused($$ select set_order_status((select id from t_pick), 'picking') $$, 'owner steps back two stages');
select set_order_status((select id from t_pick), 'shipped');
select pg_temp.check((select status from orders where id = (select id from t_pick)) = 'shipped', 'owner steps back one stage');
select pg_temp.refused($$ update profiles set role = 'sales' where id = auth.uid() $$, 'owner changes their own role');
update profiles set role = 'warehouse' where email = 'mia@orderflow.demo';
select pg_temp.check((select role from profiles where email = 'mia@orderflow.demo') = 'warehouse', 'owner changes someone else''s role');
reset role;

\o
\echo 'All RLS checks passed.'
