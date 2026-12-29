-- Run this in the Supabase Dashboard: SQL Editor > New query
-- Lets a customer see the delivery partner of their own order while it is in
-- progress. A function (not an RLS policy) so only these columns are exposed,
-- not the whole drivers row. Safe to run more than once.

create or replace function public.get_order_rider(p_order_id uuid)
returns table (full_name text, phone text, vehicle_type text, lat double precision, lng double precision)
language sql
security definer
set search_path = public
stable
as $$
  select d.full_name, d.phone, d.vehicle_type::text, d.current_lat, d.current_lng
  from public.orders o
  join public.drivers d on d.id = o.driver_id
  where o.id = p_order_id
    and o.customer_id = auth.uid()
    and o.status in ('DRIVER_ASSIGNED', 'PICKED_UP');
$$;

revoke execute on function public.get_order_rider(uuid) from public, anon;
grant execute on function public.get_order_rider(uuid) to authenticated;
