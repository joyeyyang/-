-- Follow-up audit: identities and order numbers are unique within a shop.
begin;
alter table public.staff drop constraint if exists staff_auth_user_id_key;
alter table public.staff add constraint staff_shop_auth_user_key unique (shop_id, auth_user_id);
alter table public.transactions drop constraint if exists transactions_order_number_key;
alter table public.transactions add constraint transactions_shop_order_number_key unique (shop_id, order_number);
-- Preserve the four existing menu categories, including "other".
alter table public.products drop constraint if exists products_category_check;
alter table public.products add constraint products_category_check check (category in ('bowl','addon','beverage','other'));
-- An order cannot claim a staff member or transaction from another shop.
alter table public.staff add constraint staff_shop_id_id_key unique (shop_id,id);
alter table public.transactions add constraint transactions_shop_id_id_key unique (shop_id,id);
alter table public.customer_orders add constraint customer_orders_shop_staff_fkey foreign key (shop_id,claimed_by) references public.staff(shop_id,id);
alter table public.customer_orders add constraint customer_orders_shop_transaction_fkey foreign key (shop_id,transaction_id) references public.transactions(shop_id,id);
-- Backup tables must never inherit public Data API grants.
do $$ declare r record; begin
  for r in select tablename from pg_tables where schemaname='public' and tablename like 'backup_mt_20261111_%' loop
    execute format('revoke all on table public.%I from anon, authenticated, public',r.tablename);
    execute format('alter table public.%I enable row level security',r.tablename);
  end loop;
end $$;
commit;
