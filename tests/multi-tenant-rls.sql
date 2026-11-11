-- Run in one transaction against preview schema, always roll back.
begin;
-- 多店家（multi-tenant）第二階段：收斂 anon 權限
--
-- 套用時機：新版前端（改用 get_public_menu RPC 讀菜單）已在正式環境上線之後。
--
-- 內容：
--   1. products 不再開放 anon 直接讀取；消費者一律走 get_public_menu(slug) RPC，
--      只會拿到「指定店家」的上架品項，達到店與店之間的資料隔離。
--   2. 保留 101 的 shop_id 預設值，讓尚未重新整理的既有收銀台可繼續寫入。
--   3. 移除過渡期保留的零參數身份輔助函式。

-- products：只有同店已開通人員能直接讀取
drop policy if exists "products_select_public" on public.products;
drop policy if exists "products_select_staff" on public.products;
create policy "products_select_staff" on public.products
  for select to authenticated
  using (private.current_staff_id(shop_id) is not null);

revoke select on public.products from anon;

-- 101 defaults intentionally remain. New clients always supply shop_id;
-- other shops cannot use the 101 default because RLS checks membership.
-- This protects existing cashier tabs that are still running the old JS.

-- 過渡期輔助函式退場（此時已無任何政策或 RPC 使用）
drop function if exists private.current_staff_id();
drop function if exists private.current_staff_role();

create function pg_temp.assert_ok(ok boolean, msg text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception 'ASSERTION FAILED: %',msg; end if; end $$;
select set_config('test.a',(select id::text from shops where slug='test-a'),true),set_config('test.b',(select id::text from shops where slug='test-b'),true),set_config('test.uid_a',(select id::text from auth.users where email='test-shopa@fruitbowl.dev'),true),set_config('test.uid_b',(select id::text from auth.users where email='test-shopb@fruitbowl.dev'),true);
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('test.uid_a'),true);
select pg_temp.assert_ok((select count(*) from public.products)>0,'A sees own products');
select pg_temp.assert_ok(not exists(select 1 from public.products where shop_id<>current_setting('test.a')::uuid),'A cannot see other products');
select pg_temp.assert_ok(not exists(select 1 from public.customer_orders where shop_id<>current_setting('test.a')::uuid),'A cannot see other customer orders');
select pg_temp.assert_ok(not exists(select 1 from public.transactions where shop_id<>current_setting('test.a')::uuid),'A cannot see other transactions');
select pg_temp.assert_ok(not exists(select 1 from public.expenses where shop_id<>current_setting('test.a')::uuid),'A cannot see other expenses');
select pg_temp.assert_ok(not exists(select 1 from public.staff where shop_id<>current_setting('test.a')::uuid),'A cannot see other staff');
-- The same authenticated account can create a second shop.
select public.create_shop('Rollback test only','rollback-second-shop');
select pg_temp.assert_ok((select count(*) from public.staff where auth_user_id=current_setting('test.uid_a')::uuid)=2,'same account has two memberships');
-- Wrong-shop insert must raise RLS violation, not quietly pass.
do $$ begin
  begin
    insert into public.products(id,name,price,category,shop_id) values('rls-denied','denied',1,'other',current_setting('test.b')::uuid);
    raise exception 'cross-shop insert unexpectedly passed';
  exception when insufficient_privilege then null; end;
  begin
    perform public.next_order_number_v2(current_setting('test.b')::uuid);
    raise exception 'cross-shop numbering unexpectedly passed';
  exception when insufficient_privilege then null; end;
  begin
    perform public.reset_all_data_v2(current_setting('test.b')::uuid);
    raise exception 'cross-shop reset unexpectedly passed';
  exception when insufficient_privilege then null; end;
end $$;
-- Own-shop writes and payment records both work, numbers may repeat across shops.
insert into public.products(id,name,price,category,shop_id) values('rls-a-other','test other',25,'other',current_setting('test.a')::uuid);
insert into public.transactions(id,shop_id,order_number,leader_id,leader_name,total_amount,cash_received,change_given,payment_method) values
('rls-a-cash',current_setting('test.a')::uuid,'#0001',(select id from public.staff where shop_id=current_setting('test.a')::uuid limit 1),'test',25,30,5,'cash'),
('rls-a-voucher',current_setting('test.a')::uuid,'#0002',(select id from public.staff where shop_id=current_setting('test.a')::uuid limit 1),'test',25,25,0,'voucher');
insert into public.expenses(id,title,amount,category,recorded_by,shop_id) values('rls-a-exp','test',1,'fruits','test',current_setting('test.a')::uuid);
select pg_temp.assert_ok((select count(*) from public.expenses where id='rls-a-exp')=1,'A sees own expense');
select set_config('request.jwt.claim.sub',current_setting('test.uid_b'),true);
select pg_temp.assert_ok(not exists(select 1 from public.products where shop_id<>current_setting('test.b')::uuid),'B cannot see A products');
select pg_temp.assert_ok(not exists(select 1 from public.expenses where shop_id<>current_setting('test.b')::uuid),'B cannot see A expenses');
insert into public.products(id,name,price,category,shop_id) values('rls-b-custom','test dessert',30,'custom:甜點',current_setting('test.b')::uuid);
select pg_temp.assert_ok((select count(*) from public.products where id='rls-b-custom')=1,'B owns custom category product');
select pg_temp.assert_ok(not exists(select 1 from public.customer_orders where shop_id<>current_setting('test.b')::uuid),'B cannot see A customer orders');
select pg_temp.assert_ok(not exists(select 1 from public.transactions where shop_id<>current_setting('test.b')::uuid),'B cannot see A transactions');
select pg_temp.assert_ok(not exists(select 1 from public.staff where shop_id<>current_setting('test.b')::uuid),'B cannot see A staff');
insert into public.transactions(id,shop_id,order_number,leader_id,leader_name,total_amount,cash_received,change_given,payment_method) values
('rls-b-cash',current_setting('test.b')::uuid,'#0001',(select id from public.staff where shop_id=current_setting('test.b')::uuid limit 1),'test',25,25,0,'cash');
do $$ declare n integer; begin
 update public.products set price=999 where id='rls-a-other'; get diagnostics n=row_count;
 perform pg_temp.assert_ok(n=0,'B cannot update A product');
 delete from public.transactions where id='rls-a-cash'; get diagnostics n=row_count;
 perform pg_temp.assert_ok(n=0,'B cannot delete A transaction');
end $$;
-- A cannot forge a claim/reference to B's transaction or staff.
select set_config('request.jwt.claim.sub',current_setting('test.uid_a'),true);
reset role;
select set_config('test.b_staff',(select id::text from public.staff where shop_id=current_setting('test.b')::uuid limit 1),true);
set local role authenticated;
do $$ begin
 begin
  update public.customer_orders set transaction_id='rls-b-cash' where shop_id=current_setting('test.a')::uuid;
  raise exception 'cross-shop transaction reference passed';
 exception when foreign_key_violation then null; end;
 begin
  update public.customer_orders set claimed_by=current_setting('test.b_staff')::uuid where shop_id=current_setting('test.a')::uuid;
  raise exception 'cross-shop staff reference passed';
 exception when foreign_key_violation then null; end;
end $$;
set local role anon;
select pg_temp.assert_ok(jsonb_array_length(public.get_public_menu('test-a'))>0,'anon menu RPC works');
select pg_temp.assert_ok((public.get_shop_by_slug('101')->>'slug')='101','anon shop route works');
do $$ begin
 begin perform count(*) from public.products; raise exception 'anon table read passed'; exception when insufficient_privilege then null; end;
 begin perform created_by from public.shops; raise exception 'anon owner identity read passed'; exception when insufficient_privilege then null; end;
 begin perform count(*) from public.backup_mt_20261111_staff; raise exception 'anon backup read passed'; exception when insufficient_privilege then null; end;
 begin perform public.create_shop('denied','denied-shop'); raise exception 'anon create passed'; exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
select 'PASS: RLS reads, cross-shop writes, numbering/reset denial, own cash/voucher writes, shared-account second shop, duplicate numbers scoped, anon menu and backup protection; all test writes rolled back' as result;
