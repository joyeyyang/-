-- Existing four categories keep their keys and labels; custom names stay shop-local on products.
alter table public.products drop constraint if exists products_category_check;
alter table public.products add constraint products_category_check
  check (category in ('bowl','addon','beverage','other') or (category like 'custom:%' and char_length(trim(substring(category from 8))) between 1 and 40));
