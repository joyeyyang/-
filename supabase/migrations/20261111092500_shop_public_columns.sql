-- Public routes need shop identity, never its owner's Auth UUID.
revoke select on public.shops from anon, authenticated;
grant select (id, slug, name, order_prefix, created_at) on public.shops to anon, authenticated;
