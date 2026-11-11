-- 多店家（multi-tenant）第一階段：店家與資料歸屬
--
-- 目標：把單店結帳系統升級成多店家平台，同時「101水果碗任你吃啊」完全不受影響。
--
-- 向後相容設計：
--   1. 既有資料全部歸入 slug = '101' 的店家；各表 shop_id 預設值 = 101 店家 id，
--      所以尚未更新的舊版前端寫入資料時，仍會自動落在 101。
--   2. 舊版 RPC（next_order_number / reset_all_data / create_customer_order）保留，
--      內部導向 101 店家，舊前端可繼續使用。
--   3. RLS 政策直接改寫成「依各列的 shop_id 判斷所屬店家」，
--      對 101 的既有工作人員效果完全相同。
--      唯一例外：products 的 anon 公開讀取在第二階段（lockdown）才移除，
--      因為舊版 /order 點餐頁直接查 products 表。

-- ---------------------------------------------------------------------------
-- 店家
-- ---------------------------------------------------------------------------
create table if not exists public.shops (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,31}$'),
  name text not null,
  order_prefix text not null default '#',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.shops enable row level security;

-- 店家基本資料是公開路由資訊（點餐頁需要依網址顯示店名），唯讀開放；
-- 建立／修改一律走 security definer RPC，不開放直接寫入。
drop policy if exists "shops_select_public" on public.shops;
create policy "shops_select_public" on public.shops
  for select to anon, authenticated
  using (true);

-- 每店自己的訂單序號（取代全域 order_number_seq）
create table if not exists public.shop_counters (
  shop_id uuid primary key references public.shops (id) on delete cascade,
  next_number integer not null default 1 check (next_number >= 1)
);

alter table public.shop_counters enable row level security;
-- 不對 Data API 開放任何政策：只能由下方 security definer RPC 操作。

-- 101 店家（平台第一家店，既有資料全部歸入）
insert into public.shops (slug, name, order_prefix)
values ('101', '101水果碗任你吃啊', '#101-')
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------------
-- 各資料表加 shop_id 並回填 101
-- ---------------------------------------------------------------------------
alter table public.products add column if not exists shop_id uuid references public.shops (id);
alter table public.transactions add column if not exists shop_id uuid references public.shops (id);
alter table public.expenses add column if not exists shop_id uuid references public.shops (id);
alter table public.customer_orders add column if not exists shop_id uuid references public.shops (id);
alter table public.staff add column if not exists shop_id uuid references public.shops (id);

update public.products p set shop_id = s.id from public.shops s where s.slug = '101' and p.shop_id is null;
update public.transactions t set shop_id = s.id from public.shops s where s.slug = '101' and t.shop_id is null;
update public.expenses e set shop_id = s.id from public.shops s where s.slug = '101' and e.shop_id is null;
update public.customer_orders c set shop_id = s.id from public.shops s where s.slug = '101' and c.shop_id is null;
update public.staff st set shop_id = s.id from public.shops s where s.slug = '101' and st.shop_id is null;

-- 預設值 = 101 店家：讓尚未更新的舊前端寫入時自動歸入 101（第二階段才移除）
do $$
declare
  v_shop uuid;
begin
  select id into v_shop from public.shops where slug = '101';
  execute format('alter table public.products alter column shop_id set default %L::uuid', v_shop);
  execute format('alter table public.transactions alter column shop_id set default %L::uuid', v_shop);
  execute format('alter table public.expenses alter column shop_id set default %L::uuid', v_shop);
  execute format('alter table public.customer_orders alter column shop_id set default %L::uuid', v_shop);
  execute format('alter table public.staff alter column shop_id set default %L::uuid', v_shop);
end
$$;

alter table public.products alter column shop_id set not null;
alter table public.transactions alter column shop_id set not null;
alter table public.expenses alter column shop_id set not null;
alter table public.customer_orders alter column shop_id set not null;
alter table public.staff alter column shop_id set not null;

create index if not exists products_shop_id_idx on public.products (shop_id);
create index if not exists transactions_shop_id_idx on public.transactions (shop_id, created_at desc);
create index if not exists expenses_shop_id_idx on public.expenses (shop_id);
create index if not exists customer_orders_shop_id_idx on public.customer_orders (shop_id, status, created_at desc);
create index if not exists staff_shop_id_idx on public.staff (shop_id);

-- staff email 白名單改為「店內唯一」（不同店可用同一個 Google 帳號）
alter table public.staff drop constraint if exists staff_email_key;
alter table public.staff drop constraint if exists staff_shop_email_key;
alter table public.staff add constraint staff_shop_email_key unique (shop_id, email);

-- 自助點單代碼改為「店內唯一」（不同店可以有相同代碼）
alter table public.customer_orders drop constraint if exists customer_orders_code_key;
alter table public.customer_orders drop constraint if exists customer_orders_shop_code_key;
alter table public.customer_orders add constraint customer_orders_shop_code_key unique (shop_id, code);

-- 101 的序號器接手既有 order_number_seq 的進度（單號不歸零、不重複）
insert into public.shop_counters (shop_id, next_number)
select s.id,
       case when seq.is_called then seq.last_value + 1 else seq.last_value end
from public.shops s,
     (select last_value, is_called from public.order_number_seq) seq
where s.slug = '101'
on conflict (shop_id) do nothing;

-- ---------------------------------------------------------------------------
-- 店家範圍的身份輔助函式（RLS 用）
-- ---------------------------------------------------------------------------
create or replace function private.current_staff_id(p_shop_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.id
  from public.staff s
  where s.auth_user_id = (select auth.uid())
    and s.is_active
    and s.shop_id = p_shop_id
  limit 1
$$;

create or replace function private.current_staff_role(p_shop_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select s.role
  from public.staff s
  where s.auth_user_id = (select auth.uid())
    and s.is_active
    and s.shop_id = p_shop_id
  limit 1
$$;

revoke all on function private.current_staff_id(uuid) from public;
revoke all on function private.current_staff_role(uuid) from public;
grant execute on function private.current_staff_id(uuid) to authenticated;
grant execute on function private.current_staff_role(uuid) to authenticated;

-- 舊版零參數版本保留（= 101 店家），讓舊 RPC 與過渡期政策繼續運作；
-- 第二階段 lockdown 時移除。
create or replace function private.current_staff_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select private.current_staff_id((select id from public.shops where slug = '101'))
$$;

create or replace function private.current_staff_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select private.current_staff_role((select id from public.shops where slug = '101'))
$$;

revoke all on function private.current_staff_id() from public;
revoke all on function private.current_staff_role() from public;
grant execute on function private.current_staff_id() to authenticated;
grant execute on function private.current_staff_role() to authenticated;

-- ---------------------------------------------------------------------------
-- 店家查詢（點餐頁與前端路由用；shops 本身已是公開唯讀）
-- ---------------------------------------------------------------------------
create or replace function public.get_shop_by_slug(p_slug text)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'id', s.id,
    'slug', s.slug,
    'name', s.name,
    'order_prefix', s.order_prefix
  )
  from public.shops s
  where s.slug = lower(trim(p_slug))
$$;

grant execute on function public.get_shop_by_slug(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 開店（任何登入使用者都可以建立自己的店，並自動成為該店管理員）
-- ---------------------------------------------------------------------------
create or replace function public.create_shop(
  p_name text,
  p_slug text,
  p_order_prefix text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text;
  v_shop public.shops;
  v_slug text := lower(trim(p_slug));
begin
  if v_uid is null then
    raise exception '請先登入' using errcode = '42501';
  end if;

  select email into v_email from auth.users where id = v_uid;
  if v_email is null or v_email = '' then
    raise exception '這個帳號沒有 email，無法建立店家';
  end if;

  if char_length(trim(p_name)) = 0 or char_length(trim(p_name)) > 50 then
    raise exception '店名長度需為 1–50 字';
  end if;

  if v_slug !~ '^[a-z0-9][a-z0-9-]{0,31}$' then
    raise exception '網址代號格式錯誤：小寫英文、數字、連字號，1–32 字';
  end if;

  if v_slug in ('new', 'order', 'api', 'admin', 'login', 'www', 'app', 'assets') then
    raise exception '這個網址代號是系統保留字，請換一個';
  end if;

  if exists (select 1 from public.shops where slug = v_slug) then
    raise exception '這個網址代號已被使用，請換一個';
  end if;

  insert into public.shops (slug, name, order_prefix, created_by)
  values (v_slug, trim(p_name), coalesce(nullif(trim(p_order_prefix), ''), '#'), v_uid)
  returning * into v_shop;

  insert into public.shop_counters (shop_id, next_number) values (v_shop.id, 1);

  -- 建立者自動成為該店管理員（staff 白名單第一筆）
  insert into public.staff (email, auth_user_id, name, role, title, shop_id)
  values (
    lower(v_email),
    v_uid,
    coalesce(nullif(trim(split_part(v_email, '@', 1)), ''), '管理員'),
    'admin',
    '管理員',
    v_shop.id
  );

  return jsonb_build_object(
    'id', v_shop.id,
    'slug', v_shop.slug,
    'name', v_shop.name,
    'order_prefix', v_shop.order_prefix
  );
end
$$;

revoke all on function public.create_shop(text, text, text) from anon, public;
grant execute on function public.create_shop(text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 公開菜單（消費者點餐頁用，依店家網址代號；第二階段後 anon 唯一入口）
-- ---------------------------------------------------------------------------
create or replace function public.get_public_menu(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'name', p.name,
        'price', p.price,
        'category', p.category,
        'description', p.description,
        'is_available', p.is_available,
        'popular', p.popular
      )
      order by p.created_at
    ),
    '[]'::jsonb
  )
  from public.products p
  join public.shops s on s.id = p.shop_id
  where s.slug = lower(trim(p_slug))
    and p.is_available
$$;

grant execute on function public.get_public_menu(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 自助點單（多店版）：代碼與頻率限制都依店家獨立計算
-- ---------------------------------------------------------------------------
create or replace function private.generate_customer_code(p_shop_id uuid)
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
    exit when not exists (
      select 1 from public.customer_orders
      where shop_id = p_shop_id and code = candidate
    );
  end loop;
  return candidate;
end
$$;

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
    -- 只接受「同一家店」的上架商品，前端傳來的價格不被信任
    select p.id, p.name, p.price
      into prod
      from public.products p
     where p.id = element ->> 'productId'
       and p.shop_id = new.shop_id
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
    new.code := private.generate_customer_code(new.shop_id);
  end if;

  return new;
end
$$;

create or replace function public.create_customer_order_v2(
  p_slug text,
  p_items jsonb,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shop public.shops;
  created public.customer_orders;
  recent integer;
begin
  select * into v_shop from public.shops where slug = lower(trim(p_slug));
  if not found then
    raise exception '找不到這家店';
  end if;

  -- 簡易防護：避免被大量灌單（依店家獨立計算）
  select count(*) into recent
    from public.customer_orders
   where shop_id = v_shop.id
     and created_at > now() - interval '1 minute';

  if recent > 120 then
    raise exception '目前點單過於頻繁，請稍後再試';
  end if;

  insert into public.customer_orders (shop_id, items, note)
  values (v_shop.id, p_items, p_note)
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

revoke all on function public.create_customer_order_v2(text, jsonb, text) from public;
grant execute on function public.create_customer_order_v2(text, jsonb, text) to anon, authenticated;

-- 舊版入口保留：等於對 101 店呼叫 v2（舊版點餐頁過渡期使用）
create or replace function public.create_customer_order(
  p_items jsonb,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  return public.create_customer_order_v2('101', p_items, p_note);
end
$$;

revoke all on function public.create_customer_order(jsonb, text) from public;
grant execute on function public.create_customer_order(jsonb, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 訂單編號（多店版）：每店獨立序號＋店家自訂前綴
-- ---------------------------------------------------------------------------
create or replace function public.next_order_number_v2(p_shop_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_num integer;
  v_prefix text;
begin
  if private.current_staff_id(p_shop_id) is null then
    raise exception '未授權：請先登入並確認帳號已開通' using errcode = '42501';
  end if;

  update public.shop_counters
     set next_number = next_number + 1
   where shop_id = p_shop_id
  returning next_number - 1 into v_num;

  if not found then
    insert into public.shop_counters (shop_id, next_number)
    values (p_shop_id, 2)
    on conflict (shop_id) do update set next_number = public.shop_counters.next_number + 1
    returning next_number - 1 into v_num;
  end if;

  select order_prefix into v_prefix from public.shops where id = p_shop_id;

  return coalesce(v_prefix, '#') || lpad(v_num::text, 4, '0');
end
$$;

revoke all on function public.next_order_number_v2(uuid) from anon, public;
grant execute on function public.next_order_number_v2(uuid) to authenticated;

-- 舊版入口保留：等於對 101 店取號（舊版 POS 過渡期使用；序號延續 order_number_seq）
create or replace function public.next_order_number()
returns text
language plpgsql
security definer
set search_path = public
as $$
begin
  return public.next_order_number_v2((select id from public.shops where slug = '101'));
end
$$;

revoke all on function public.next_order_number() from anon, public;
grant execute on function public.next_order_number() to authenticated;

-- ---------------------------------------------------------------------------
-- 清空重設（多店版）：只清自己店家的資料，序號歸 1
--   順帶修正已知問題：先刪除參照本店交易的自助點單條碼，
--   避免「清空重設」因外鍵參照失敗（2026-11 容量檢查時發現）。
-- ---------------------------------------------------------------------------
create or replace function public.reset_all_data_v2(p_shop_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if private.current_staff_role(p_shop_id) is distinct from 'admin' then
    raise exception '未授權：只有管理員可以清空重設' using errcode = '42501';
  end if;

  delete from public.customer_orders
   where shop_id = p_shop_id
     and transaction_id in (select id from public.transactions where shop_id = p_shop_id);
  delete from public.transactions where shop_id = p_shop_id;
  delete from public.expenses where shop_id = p_shop_id;
  delete from public.products where shop_id = p_shop_id;

  insert into public.shop_counters (shop_id, next_number)
  values (p_shop_id, 1)
  on conflict (shop_id) do update set next_number = 1;
end
$$;

revoke all on function public.reset_all_data_v2(uuid) from anon, public;
grant execute on function public.reset_all_data_v2(uuid) to authenticated;

-- 舊版入口保留：等於對 101 店重設
create or replace function public.reset_all_data()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.reset_all_data_v2((select id from public.shops where slug = '101'));
end
$$;

revoke all on function public.reset_all_data() from anon, public;
grant execute on function public.reset_all_data() to authenticated;

-- ---------------------------------------------------------------------------
-- 永久刪除訂單（多店版）：依該筆訂單所屬店家檢查管理員身份
-- ---------------------------------------------------------------------------
create or replace function public.delete_transaction(p_transaction_id text)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_shop uuid;
begin
  select shop_id into v_shop from public.transactions where id = p_transaction_id;

  if not found then
    raise exception '找不到該筆訂單';
  end if;

  if private.current_staff_role(v_shop) is distinct from 'admin' then
    raise exception '未授權：只有管理員可以刪除訂單' using errcode = '42501';
  end if;

  -- 先刪除參照此交易的自助點單條碼紀錄（與下一步同一個資料庫交易）
  delete from public.customer_orders
   where transaction_id = p_transaction_id;

  delete from public.transactions
   where id = p_transaction_id;
end
$$;

revoke all on function public.delete_transaction(text) from anon, public;
grant execute on function public.delete_transaction(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 最後一位管理員保護改為「店內」計算
-- ---------------------------------------------------------------------------
create or replace function private.prevent_last_admin_removal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  remaining_admins integer;
begin
  if tg_op = 'DELETE' then
    if old.role = 'admin' and old.is_active then
      select count(*) into remaining_admins
        from public.staff
       where role = 'admin' and is_active and id <> old.id and shop_id = old.shop_id;
      if remaining_admins = 0 then
        raise exception '不可刪除最後一位管理員';
      end if;
    end if;
    return old;
  end if;

  if old.role = 'admin' and old.is_active
     and (new.role <> 'admin' or new.is_active = false) then
    select count(*) into remaining_admins
      from public.staff
     where role = 'admin' and is_active and id <> old.id and shop_id = old.shop_id;
    if remaining_admins = 0 then
      raise exception '不可降級或停用最後一位管理員';
    end if;
  end if;

  return new;
end
$$;

-- ---------------------------------------------------------------------------
-- RLS 政策改寫：依各列 shop_id 判斷「同一家店的已開通人員 / 管理員」
-- （對 101 既有人員效果不變；products 的 anon 公開讀取第二階段才移除）
-- ---------------------------------------------------------------------------

-- products：維持公開唯讀（過渡期），店員管理權限改為店內管理員
drop policy if exists "products_select_staff" on public.products;
drop policy if exists "products_admin_insert" on public.products;
drop policy if exists "products_admin_update" on public.products;
drop policy if exists "products_admin_delete" on public.products;

create policy "products_admin_insert" on public.products
  for insert to authenticated
  with check (private.current_staff_role(shop_id) = 'admin');

create policy "products_admin_update" on public.products
  for update to authenticated
  using (private.current_staff_role(shop_id) = 'admin')
  with check (private.current_staff_role(shop_id) = 'admin');

create policy "products_admin_delete" on public.products
  for delete to authenticated
  using (private.current_staff_role(shop_id) = 'admin');

-- transactions：同店人員可看；只能建立自己的單；店內管理員可改／刪
drop policy if exists "transactions_select_staff" on public.transactions;
drop policy if exists "transactions_insert_self" on public.transactions;
drop policy if exists "transactions_admin_update" on public.transactions;
drop policy if exists "transactions_admin_delete" on public.transactions;

create policy "transactions_select_staff" on public.transactions
  for select to authenticated
  using (private.current_staff_id(shop_id) is not null);

create policy "transactions_insert_self" on public.transactions
  for insert to authenticated
  with check (
    private.current_staff_id(shop_id) is not null
    and leader_id = private.current_staff_id(shop_id)
  );

create policy "transactions_admin_update" on public.transactions
  for update to authenticated
  using (private.current_staff_role(shop_id) = 'admin')
  with check (private.current_staff_role(shop_id) = 'admin');

create policy "transactions_admin_delete" on public.transactions
  for delete to authenticated
  using (private.current_staff_role(shop_id) = 'admin');

-- expenses：店內管理員專用
drop policy if exists "expenses_admin_select" on public.expenses;
drop policy if exists "expenses_admin_insert" on public.expenses;
drop policy if exists "expenses_admin_update" on public.expenses;
drop policy if exists "expenses_admin_delete" on public.expenses;

create policy "expenses_admin_select" on public.expenses
  for select to authenticated
  using (private.current_staff_role(shop_id) = 'admin');

create policy "expenses_admin_insert" on public.expenses
  for insert to authenticated
  with check (private.current_staff_role(shop_id) = 'admin');

create policy "expenses_admin_update" on public.expenses
  for update to authenticated
  using (private.current_staff_role(shop_id) = 'admin')
  with check (private.current_staff_role(shop_id) = 'admin');

create policy "expenses_admin_delete" on public.expenses
  for delete to authenticated
  using (private.current_staff_role(shop_id) = 'admin');

-- customer_orders：同店人員可查／更新；店內管理員可刪
drop policy if exists "customer_orders_staff_select" on public.customer_orders;
drop policy if exists "customer_orders_staff_update" on public.customer_orders;
drop policy if exists "customer_orders_admin_delete" on public.customer_orders;

create policy "customer_orders_staff_select" on public.customer_orders
  for select to authenticated
  using (private.current_staff_id(shop_id) is not null);

create policy "customer_orders_staff_update" on public.customer_orders
  for update to authenticated
  using (private.current_staff_id(shop_id) is not null)
  with check (private.current_staff_id(shop_id) is not null);

create policy "customer_orders_admin_delete" on public.customer_orders
  for delete to authenticated
  using (private.current_staff_role(shop_id) = 'admin');

-- staff：同店人員可讀名單；店內管理員可維護
drop policy if exists "staff_select_authenticated" on public.staff;
drop policy if exists "staff_admin_insert" on public.staff;
drop policy if exists "staff_admin_update" on public.staff;
drop policy if exists "staff_admin_delete" on public.staff;

create policy "staff_select_authenticated" on public.staff
  for select to authenticated
  using (private.current_staff_id(shop_id) is not null);

create policy "staff_admin_insert" on public.staff
  for insert to authenticated
  with check (private.current_staff_role(shop_id) = 'admin');

create policy "staff_admin_update" on public.staff
  for update to authenticated
  using (private.current_staff_role(shop_id) = 'admin')
  with check (private.current_staff_role(shop_id) = 'admin');

create policy "staff_admin_delete" on public.staff
  for delete to authenticated
  using (private.current_staff_role(shop_id) = 'admin');
