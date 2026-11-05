-- 101水果碗任你吃啊 園遊會結帳系統 — 初始資料表結構
-- 資料表：products / transactions / expenses
-- 訂單編號由 sequence + RPC 產生，避免多台裝置同時結帳撞號

-- ---------------------------------------------------------------------------
-- 商品品項
-- ---------------------------------------------------------------------------
create table if not exists public.products (
  id text primary key,
  name text not null,
  price integer not null default 0 check (price >= 0),
  category text not null check (category in ('bowl', 'addon', 'beverage')),
  description text,
  is_available boolean not null default true,
  popular boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 交易紀錄（items 以 jsonb 保存品項明細）
-- ---------------------------------------------------------------------------
create table if not exists public.transactions (
  id text primary key,
  order_number text not null unique,
  created_at timestamptz not null default now(),
  leader_id text not null,
  leader_name text not null,
  items jsonb not null default '[]'::jsonb,
  total_amount integer not null default 0 check (total_amount >= 0),
  cash_received integer not null default 0 check (cash_received >= 0),
  change_given integer not null default 0 check (change_given >= 0),
  payment_method text not null check (payment_method in ('cash', 'voucher', 'linepay')),
  note text,
  status text not null default 'completed' check (status in ('completed', 'voided')),
  void_reason text,
  updated_at timestamptz,
  updated_by text
);

create index if not exists transactions_created_at_idx
  on public.transactions (created_at desc);
create index if not exists transactions_status_idx
  on public.transactions (status);

-- ---------------------------------------------------------------------------
-- 攤位支出
-- ---------------------------------------------------------------------------
create table if not exists public.expenses (
  id text primary key,
  title text not null,
  amount integer not null default 0 check (amount >= 0),
  category text not null check (category in ('fruits', 'packaging', 'ice_condiments', 'deco_misc')),
  recorded_by text not null,
  spent_on date not null default current_date,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists expenses_created_at_idx
  on public.expenses (created_at desc);

-- ---------------------------------------------------------------------------
-- 訂單編號序號：多裝置同時結帳時仍能取得唯一編號
-- ---------------------------------------------------------------------------
create sequence if not exists public.order_number_seq start with 1;

create or replace function public.next_order_number()
returns text
language sql
security invoker
set search_path = public
as $$
  select '#101-' || lpad(nextval('public.order_number_seq')::text, 4, '0');
$$;

-- 管理員「全部歸零」：清空三張表並將訂單序號歸 1
create or replace function public.reset_all_data()
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  delete from public.transactions;
  delete from public.expenses;
  delete from public.products;
  perform setval('public.order_number_seq', 1, false);
end;
$$;

-- ---------------------------------------------------------------------------
-- 權限（Data API）：anon / authenticated 可存取
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;

grant select, insert, update, delete
  on public.products, public.transactions, public.expenses
  to anon, authenticated;

grant usage, select, update on sequence public.order_number_seq to anon, authenticated;

grant execute on function public.next_order_number() to anon, authenticated;
grant execute on function public.reset_all_data() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- RLS：本系統為園遊會攤位共用資料（無帳號登入機制，以裝置切換角色），
-- 因此 anon 需要完整讀寫權限；仍保留 RLS 以便日後加入登入時收斂。
-- ---------------------------------------------------------------------------
alter table public.products enable row level security;
alter table public.transactions enable row level security;
alter table public.expenses enable row level security;

drop policy if exists "booth_select_products" on public.products;
create policy "booth_select_products" on public.products
  for select to anon, authenticated using (true);
drop policy if exists "booth_insert_products" on public.products;
create policy "booth_insert_products" on public.products
  for insert to anon, authenticated with check (true);
drop policy if exists "booth_update_products" on public.products;
create policy "booth_update_products" on public.products
  for update to anon, authenticated using (true) with check (true);
drop policy if exists "booth_delete_products" on public.products;
create policy "booth_delete_products" on public.products
  for delete to anon, authenticated using (true);

drop policy if exists "booth_select_transactions" on public.transactions;
create policy "booth_select_transactions" on public.transactions
  for select to anon, authenticated using (true);
drop policy if exists "booth_insert_transactions" on public.transactions;
create policy "booth_insert_transactions" on public.transactions
  for insert to anon, authenticated with check (true);
drop policy if exists "booth_update_transactions" on public.transactions;
create policy "booth_update_transactions" on public.transactions
  for update to anon, authenticated using (true) with check (true);
drop policy if exists "booth_delete_transactions" on public.transactions;
create policy "booth_delete_transactions" on public.transactions
  for delete to anon, authenticated using (true);

drop policy if exists "booth_select_expenses" on public.expenses;
create policy "booth_select_expenses" on public.expenses
  for select to anon, authenticated using (true);
drop policy if exists "booth_insert_expenses" on public.expenses;
create policy "booth_insert_expenses" on public.expenses
  for insert to anon, authenticated with check (true);
drop policy if exists "booth_update_expenses" on public.expenses;
create policy "booth_update_expenses" on public.expenses
  for update to anon, authenticated using (true) with check (true);
drop policy if exists "booth_delete_expenses" on public.expenses;
create policy "booth_delete_expenses" on public.expenses
  for delete to anon, authenticated using (true);

-- ---------------------------------------------------------------------------
-- Realtime：讓多台裝置（組長 POS / 管理員監看）即時同步
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'products'
  ) then
    alter publication supabase_realtime add table public.products;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'transactions'
  ) then
    alter publication supabase_realtime add table public.transactions;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'expenses'
  ) then
    alter publication supabase_realtime add table public.expenses;
  end if;
end
$$;
