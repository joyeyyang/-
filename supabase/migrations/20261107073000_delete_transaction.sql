-- 永久刪除訂單（管理員專用）
--
-- 為什麼需要 RPC：刪除交易時必須同時移除參照它的自助點單
-- （customer_orders.transaction_id 外鍵沒有 ON DELETE CASCADE）。
-- 從前端分兩次刪除不是原子操作——第二步失敗會留下只刪一半的狀態。
-- 改用單一函式：Postgres 會把整個函式包在同一個交易裡，
-- 任一步失敗就整體 rollback，不留半套。
--
-- 安全：security invoker（以呼叫者身份執行）＋ 函式內明確管理員檢查；
-- 底層 transactions / customer_orders 的 RLS 政策（僅管理員可刪）會再驗一次。

create or replace function public.delete_transaction(p_transaction_id text)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if private.current_staff_role() is distinct from 'admin' then
    raise exception '未授權：只有管理員可以刪除訂單' using errcode = '42501';
  end if;

  -- 先刪除參照此交易的自助點單條碼紀錄（與下一步同一個資料庫交易）
  delete from public.customer_orders
   where transaction_id = p_transaction_id;

  delete from public.transactions
   where id = p_transaction_id;

  if not found then
    raise exception '找不到該筆訂單';
  end if;
end
$$;

revoke all on function public.delete_transaction(text) from anon, public;
grant execute on function public.delete_transaction(text) to authenticated;
