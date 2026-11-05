-- 收斂資料表權限：只有登入且已開通的 staff 能存取
-- 組長：可看全場流水（唯讀）、可建立自己的交易
-- 管理員：商品維護、支出、修改／作廢、清空重設

-- ---------------------------------------------------------------------------
-- 1. 移除原本對 anon 全開的政策
-- ---------------------------------------------------------------------------
drop policy if exists "booth_select_products" on public.products;
drop policy if exists "booth_insert_products" on public.products;
drop policy if exists "booth_update_products" on public.products;
drop policy if exists "booth_delete_products" on public.products;

drop policy if exists "booth_select_transactions" on public.transactions;
drop policy if exists "booth_insert_transactions" on public.transactions;
drop policy if exists "booth_update_transactions" on public.transactions;
drop policy if exists "booth_delete_transactions" on public.transactions;

drop policy if exists "booth_select_expenses" on public.expenses;
drop policy if exists "booth_insert_expenses" on public.expenses;
drop policy if exists "booth_update_expenses" on public.expenses;
drop policy if exists "booth_delete_expenses" on public.expenses;

-- ---------------------------------------------------------------------------
-- 2. 撤銷 anon 的所有存取（含 RPC 與 sequence）
-- ---------------------------------------------------------------------------
revoke all on public.products, public.transactions, public.expenses from anon;
revoke all on public.staff from anon;
revoke all on sequence public.order_number_seq from anon, public;
revoke execute on function public.next_order_number() from anon, public;
revoke execute on function public.reset_all_data() from anon, public;

grant select, insert, update, delete
  on public.products, public.transactions, public.expenses
  to authenticated;
grant usage, select, update on sequence public.order_number_seq to authenticated;
grant execute on function public.next_order_number() to authenticated;
grant execute on function public.reset_all_data() to authenticated;

-- ---------------------------------------------------------------------------
-- 3. 交易負責人改為 staff.id（登入者身份，無法冒名）
-- ---------------------------------------------------------------------------
alter table public.transactions
  alter column leader_id type uuid using leader_id::uuid;

alter table public.transactions
  add constraint transactions_leader_id_fkey
  foreign key (leader_id) references public.staff (id);

-- ---------------------------------------------------------------------------
-- 4. 各資料表 RLS
-- ---------------------------------------------------------------------------
alter table public.products enable row level security;
alter table public.transactions enable row level security;
alter table public.expenses enable row level security;

-- 商品：所有已開通人員可讀（POS 菜單），只有管理員可維護
drop policy if exists "products_select_staff" on public.products;
create policy "products_select_staff" on public.products
  for select to authenticated
  using (private.current_staff_id() is not null);

drop policy if exists "products_admin_insert" on public.products;
create policy "products_admin_insert" on public.products
  for insert to authenticated
  with check (private.current_staff_role() = 'admin');

drop policy if exists "products_admin_update" on public.products;
create policy "products_admin_update" on public.products
  for update to authenticated
  using (private.current_staff_role() = 'admin')
  with check (private.current_staff_role() = 'admin');

drop policy if exists "products_admin_delete" on public.products;
create policy "products_admin_delete" on public.products
  for delete to authenticated
  using (private.current_staff_role() = 'admin');

-- 交易：已開通人員可看全場；只能建立「自己」的單；只有管理員能改／作廢
drop policy if exists "transactions_select_staff" on public.transactions;
create policy "transactions_select_staff" on public.transactions
  for select to authenticated
  using (private.current_staff_id() is not null);

drop policy if exists "transactions_insert_self" on public.transactions;
create policy "transactions_insert_self" on public.transactions
  for insert to authenticated
  with check (
    private.current_staff_id() is not null
    and leader_id = private.current_staff_id()
  );

drop policy if exists "transactions_admin_update" on public.transactions;
create policy "transactions_admin_update" on public.transactions
  for update to authenticated
  using (private.current_staff_role() = 'admin')
  with check (private.current_staff_role() = 'admin');

drop policy if exists "transactions_admin_delete" on public.transactions;
create policy "transactions_admin_delete" on public.transactions
  for delete to authenticated
  using (private.current_staff_role() = 'admin');

-- 支出：管理員專用
drop policy if exists "expenses_admin_select" on public.expenses;
create policy "expenses_admin_select" on public.expenses
  for select to authenticated
  using (private.current_staff_role() = 'admin');

drop policy if exists "expenses_admin_insert" on public.expenses;
create policy "expenses_admin_insert" on public.expenses
  for insert to authenticated
  with check (private.current_staff_role() = 'admin');

drop policy if exists "expenses_admin_update" on public.expenses;
create policy "expenses_admin_update" on public.expenses
  for update to authenticated
  using (private.current_staff_role() = 'admin')
  with check (private.current_staff_role() = 'admin');

drop policy if exists "expenses_admin_delete" on public.expenses;
create policy "expenses_admin_delete" on public.expenses
  for delete to authenticated
  using (private.current_staff_role() = 'admin');

-- ---------------------------------------------------------------------------
-- 5. RPC 加上登入／角色檢查
-- ---------------------------------------------------------------------------
create or replace function public.next_order_number()
returns text
language plpgsql
security invoker
set search_path = public
as $$
begin
  if private.current_staff_id() is null then
    raise exception '未授權：請先登入並確認帳號已開通' using errcode = '42501';
  end if;

  return '#101-' || lpad(nextval('public.order_number_seq')::text, 4, '0');
end
$$;

create or replace function public.reset_all_data()
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if private.current_staff_role() is distinct from 'admin' then
    raise exception '未授權：只有管理員可以清空重設' using errcode = '42501';
  end if;

  delete from public.transactions where true;
  delete from public.expenses where true;
  delete from public.products where true;
  perform setval('public.order_number_seq', 1, false);
end
$$;

revoke execute on function public.next_order_number() from anon, public;
revoke execute on function public.reset_all_data() from anon, public;
grant execute on function public.next_order_number() to authenticated;
grant execute on function public.reset_all_data() to authenticated;
