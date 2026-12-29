-- Repair orders accepted by a driver before the client explicitly wrote
-- driver_id. Run this once in Supabase SQL Editor if older accepted orders
-- are missing from the driver's active-delivery screen.

update public.orders o
set driver_id = offers.driver_id
from public.order_assignment_offers offers
where offers.order_id = o.id
  and offers.status = 'ACCEPTED'
  and o.status in ('DRIVER_ASSIGNED', 'PICKED_UP')
  and o.driver_id is null;
