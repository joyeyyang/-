-- 多店家（multi-tenant）第二階段：收斂 anon 權限
--
-- 套用時機：新版前端（改用 get_public_menu RPC 讀菜單）已在正式環境上線之後。
--
-- 內容：
--   1. products 不再開放 anon 直接讀取；消費者一律走 get_public_menu(slug) RPC，
--      只會拿到「指定店家」的上架品項，達到店與店之間的資料隔離。
--   2. 移除各表 shop_id 的 101 預設值（舊版前端已全面下架）。
--   3. 移除過渡期保留的零參數身份輔助函式。

-- products：只有同店已開通人員能直接讀取
drop policy if exists "products_select_public" on public.products;
drop policy if exists "products_select_staff" on public.products;
create policy "products_select_staff" on public.products
  for select to authenticated
  using (private.current_staff_id(shop_id) is not null);

revoke select on public.products from anon;

-- 舊版前端已下架，shop_id 不再有預設歸屬
alter table public.products alter column shop_id drop default;
alter table public.transactions alter column shop_id drop default;
alter table public.expenses alter column shop_id drop default;
alter table public.customer_orders alter column shop_id drop default;
alter table public.staff alter column shop_id drop default;

-- 過渡期輔助函式退場（此時已無任何政策或 RPC 使用）
drop function if exists private.current_staff_id();
drop function if exists private.current_staff_role();
