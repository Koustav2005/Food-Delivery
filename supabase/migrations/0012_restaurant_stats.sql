-- Run this in the Supabase Dashboard: SQL Editor > New query
-- Builds on 0004 (restaurants, menu, ratings, orders).
-- Aggregate-only views that power restaurant discovery (sorting / filters /
-- bestseller badges). They expose counts and averages, never raw orders or
-- customer data, so they are safe to make readable by everyone even though
-- `orders` / `order_items` are private. (Views run with the owner's rights, which
-- is what lets them count other customers' orders without exposing them.)

create or replace view public.restaurant_stats as
select
  r.id as restaurant_id,
  (select round(avg(x.rating)::numeric, 1)
     from public.restaurant_ratings x where x.restaurant_id = r.id) as avg_rating,
  (select count(*)::int
     from public.restaurant_ratings x where x.restaurant_id = r.id) as rating_count,
  -- "cost for two" = twice the average price of what is currently on the menu
  (select round(2 * avg(m.price))::int
     from public.menu_items m
     where m.restaurant_id = r.id and m.is_available) as cost_for_two,
  coalesce(
    (select bool_and(m.is_veg)
       from public.menu_items m
       where m.restaurant_id = r.id and m.is_available),
    false
  ) as pure_veg
from public.restaurants r;

create or replace view public.menu_item_popularity as
select
  oi.menu_item_id,
  mi.restaurant_id,
  sum(oi.quantity)::int as times_ordered
from public.order_items oi
join public.orders o on o.id = oi.order_id and o.status = 'DELIVERED'
join public.menu_items mi on mi.id = oi.menu_item_id
group by oi.menu_item_id, mi.restaurant_id;

grant select on public.restaurant_stats to anon, authenticated;
grant select on public.menu_item_popularity to anon, authenticated;

-- Speeds up dish search (ilike on name) a little and the per-restaurant lookups above.
create index if not exists idx_restaurant_ratings_rest_rating
  on public.restaurant_ratings (restaurant_id, rating);
