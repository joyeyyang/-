-- 人員白名單與角色（Google 登入用）
--
-- 設計重點：
-- 1. staff.email 是白名單來源：管理員在 App 內輸入對方的 Google 帳號即可加入。
-- 2. 對方第一次登入時，由 trigger 自動把 auth.users.id 綁到 staff.auth_user_id。
-- 3. 角色即時生效：RLS 直接查 staff 表，不需要等 JWT 更新。

create table if not exists public.staff (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  auth_user_id uuid unique references auth.users (id) on delete set null,
  name text not null,
  role text not null default 'leader' check (role in ('admin', 'leader')),
  title text,
  window_no text,
  avatar_color text not null default 'bg-zinc-800 text-white',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists staff_auth_user_id_idx on public.staff (auth_user_id);

alter table public.staff enable row level security;

-- ---------------------------------------------------------------------------
-- 私有 schema：放不曝露給 Data API 的輔助函式（避免被當成公開 RPC）
-- ---------------------------------------------------------------------------
create schema if not exists private;
grant usage on schema private to authenticated;

-- 目前登入者對應的 staff.id（未開通或已停用時為 null）
create or replace function private.current_staff_id()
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
  limit 1
$$;

-- 目前登入者的角色（'admin' / 'leader' / null）
create or replace function private.current_staff_role()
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
  limit 1
$$;

revoke all on function private.current_staff_id() from public;
revoke all on function private.current_staff_role() from public;
grant execute on function private.current_staff_id() to authenticated;
grant execute on function private.current_staff_role() to authenticated;

-- ---------------------------------------------------------------------------
-- 自動綁定：管理員先加 email、對方後登入
-- ---------------------------------------------------------------------------
create or replace function private.link_staff_on_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.staff s
     set auth_user_id = new.id
   where s.auth_user_id is null
     and lower(s.email) = lower(new.email);
  return new;
end
$$;

drop trigger if exists on_auth_user_created_link_staff on auth.users;
create trigger on_auth_user_created_link_staff
  after insert on auth.users
  for each row execute function private.link_staff_on_signup();

-- ---------------------------------------------------------------------------
-- 自動綁定：對方先登入過、管理員後加入 email
-- ---------------------------------------------------------------------------
create or replace function private.link_staff_to_existing_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.auth_user_id is null then
    update public.staff s
       set auth_user_id = u.id
      from auth.users u
     where s.id = new.id
       and s.auth_user_id is null
       and lower(u.email) = lower(new.email);
  end if;
  return new;
end
$$;

drop trigger if exists on_staff_email_added on public.staff;
create trigger on_staff_email_added
  after insert or update of email on public.staff
  for each row execute function private.link_staff_to_existing_user();

-- ---------------------------------------------------------------------------
-- 保護：不可降級／停用／刪除最後一位管理員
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
       where role = 'admin' and is_active and id <> old.id;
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
     where role = 'admin' and is_active and id <> old.id;
    if remaining_admins = 0 then
      raise exception '不可降級或停用最後一位管理員';
    end if;
  end if;

  return new;
end
$$;

drop trigger if exists staff_prevent_last_admin on public.staff;
create trigger staff_prevent_last_admin
  before update or delete on public.staff
  for each row execute function private.prevent_last_admin_removal();

-- ---------------------------------------------------------------------------
-- staff 表權限與 RLS
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on public.staff to authenticated;

drop policy if exists "staff_select_authenticated" on public.staff;
create policy "staff_select_authenticated" on public.staff
  for select to authenticated
  using (private.current_staff_id() is not null);

drop policy if exists "staff_admin_insert" on public.staff;
create policy "staff_admin_insert" on public.staff
  for insert to authenticated
  with check (private.current_staff_role() = 'admin');

drop policy if exists "staff_admin_update" on public.staff;
create policy "staff_admin_update" on public.staff
  for update to authenticated
  using (private.current_staff_role() = 'admin')
  with check (private.current_staff_role() = 'admin');

drop policy if exists "staff_admin_delete" on public.staff;
create policy "staff_admin_delete" on public.staff
  for delete to authenticated
  using (private.current_staff_role() = 'admin');
