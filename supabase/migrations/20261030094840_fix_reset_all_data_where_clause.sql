-- 修正：Supabase 的 safeupdate 會擋下沒有 WHERE 子句的 DELETE，
-- 因此 reset_all_data() 的 delete 語句需明確帶上 where true。

create or replace function public.reset_all_data()
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  delete from public.transactions where true;
  delete from public.expenses where true;
  delete from public.products where true;
  perform setval('public.order_number_seq', 1, false);
end;
$$;

grant execute on function public.reset_all_data() to anon, authenticated;
