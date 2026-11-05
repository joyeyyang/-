-- 消費者自助點餐單
--
-- 流程：消費者在公開頁面（/order，免登入）選好品項 → 由 RPC 產生一張待處理點單與短代碼
--       → 畫面顯示 QR／條碼 → 組長掃描或輸入代碼 → 帶入 POS 並結帳。
--
-- 安全設計：
-- 1. 消費者只能透過 RPC public.create_customer_order() 建立點單，不能直接讀寫資料表。
-- 2. 價格一律由資料庫依 products 現價重算（BEFORE INSERT trigger），前端傳來的價格不被信任。
-- 3. 只有已開通的工作人員能查詢／更新點單；刪除僅限管理員。

create table if not exists public.customer_orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  items jsonb not null default '[]'::jsonb,
  total_amount integer not null default 0 check (total_amount >= 0),
  item_count integer not null default 0 check (item_count >= 0),
  note text,
  status text not null default 'pending' check (status in ('pending', 'done', 'cancelled')),
  claimed_by uuid references public.staff (id),
  claimed_at timestamptz,
  transaction_id text references public.transactions (id),
  created_at timestamptz not null default now()
);

create index if not exists customer_orders_status_idx
  on public.customer_orders (status, created_at desc);
create index if not exists customer_orders_created_idx
  on public.customer_orders (created_at desc);

-- ---------------------------------------------------------------------------
-- 產生短代碼（排除易混淆字元 0/O/1/I）
-- ---------------------------------------------------------------------------
create or replace function private.generate_customer_code()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  candidate text;
  i integer;
begin
  for attempt in 1..20 loop
    candidate := 'C-';
    for i in 1..5 loop
      candidate := candidate
        || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.customer_orders where code = candidate);
  end loop;
  return candidate;
end
$$;

-- ---------------------------------------------------------------------------
-- 由資料庫重算品項與金額（防止前端竄改價格）
-- ---------------------------------------------------------------------------
create or replace function private.normalize_customer_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  element jsonb;
  normalized jsonb := '[]'::jsonb;
  prod record;
  qty integer;
  subtotal integer;
  total integer := 0;
  units integer := 0;
begin
  if jsonb_typeof(new.items) <> 'array' then
    raise exception 'items 必須是陣列';
  end if;

  if jsonb_array_length(new.items) = 0 then
    raise exception '請至少選擇一項商品';
  end if;

  if jsonb_array_length(new.items) > 30 then
    raise exception '品項數量過多，請分批點單';
  end if;

  for element in select * from jsonb_array_elements(new.items) loop
    select p.id, p.name, p.price
      into prod
      from public.products p
     where p.id = element ->> 'productId'
       and p.is_available;

    if not found then
      raise exception '品項不存在或已售完，請重新整理菜單';
    end if;

    qty := greatest(1, least(99, coalesce((element ->> 'quantity')::int, 1)));
    subtotal := prod.price * qty;
    total := total + subtotal;
    units := units + qty;

    normalized := normalized || jsonb_build_object(
      'productId', prod.id,
      'productName', prod.name,
      'price', prod.price,
      'quantity', qty,
      'subtotal', subtotal
    );
  end loop;

  new.items := normalized;
  new.total_amount := total;
  new.item_count := units;
  new.note := nullif(left(coalesce(new.note, ''), 200), '');

  if new.status is distinct from 'pending' then
    new.status := 'pending';
  end if;

  if new.code is null or length(trim(new.code)) = 0 then
    new.code := private.generate_customer_code();
  end if;

  return new;
end
$$;

drop trigger if exists customer_orders_normalize on public.customer_orders;
create trigger customer_orders_normalize
  before insert on public.customer_orders
  for each row execute function private.normalize_customer_order();

-- ---------------------------------------------------------------------------
-- 消費者建立點單（唯一入口；anon 可呼叫）
-- ---------------------------------------------------------------------------
create or replace function public.create_customer_order(
  p_items jsonb,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  created public.customer_orders;
  recent integer;
begin
  -- 簡易防護：避免被大量灌單
  select count(*) into recent
    from public.customer_orders
   where created_at > now() - interval '1 minute';

  if recent > 120 then
    raise exception '目前點單過於頻繁，請稍後再試';
  end if;

  insert into public.customer_orders (items, note)
  values (p_items, p_note)
  returning * into created;

  return jsonb_build_object(
    'code', created.code,
    'items', created.items,
    'total_amount', created.total_amount,
    'item_count', created.item_count,
    'created_at', created.created_at
  );
end
$$;

revoke all on function public.create_customer_order(jsonb, text) from public;
grant execute on function public.create_customer_order(jsonb, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 公開菜單：消費者可以讀取商品（僅開放必要欄位）
-- ---------------------------------------------------------------------------
drop policy if exists "products_select_staff" on public.products;
create policy "products_select_public" on public.products
  for select to anon, authenticated
  using (true);

revoke all on public.products from anon;
grant select (id, name, price, category, description, is_available, popular)
  on public.products to anon;

-- ---------------------------------------------------------------------------
-- customer_orders 權限與 RLS
-- ---------------------------------------------------------------------------
alter table public.customer_orders enable row level security;

grant select, update, delete on public.customer_orders to authenticated;

-- 消費者（anon）不得直接讀寫，只能透過 RPC 建立
revoke all on public.customer_orders from anon;

drop policy if exists "customer_orders_staff_select" on public.customer_orders;
create policy "customer_orders_staff_select" on public.customer_orders
  for select to authenticated
  using (private.current_staff_id() is not null);

drop policy if exists "customer_orders_staff_update" on public.customer_orders;
create policy "customer_orders_staff_update" on public.customer_orders
  for update to authenticated
  using (private.current_staff_id() is not null)
  with check (private.current_staff_id() is not null);

drop policy if exists "customer_orders_admin_delete" on public.customer_orders;
create policy "customer_orders_admin_delete" on public.customer_orders
  for delete to authenticated
  using (private.current_staff_role() = 'admin');

-- ---------------------------------------------------------------------------
-- Realtime：讓組長端即時看到新的自助點單
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'customer_orders'
  ) then
    alter publication supabase_realtime add table public.customer_orders;
  end if;
end
$$;
