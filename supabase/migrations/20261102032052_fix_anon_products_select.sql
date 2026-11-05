-- 修正：公開菜單無法讀取
--
-- 先前只開放部分欄位給 anon，但前端查詢使用 order by created_at，
-- PostgREST 需要該欄位的 SELECT 權限，因此回傳 permission denied。
-- products 只有菜單資訊（名稱／價格／分類／描述），直接開放整表 SELECT 較單純。

grant select on public.products to anon;

-- 重新確認 RLS：任何人皆可讀取菜單（實際品項由店家自行維護）
drop policy if exists "products_select_public" on public.products;
create policy "products_select_public" on public.products
  for select to anon, authenticated
  using (true);
