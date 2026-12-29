-- Run this in the Supabase Dashboard: SQL Editor > New query
-- Builds on 0004 (orders, addresses) and 0005 (order_assignment_offers).
--
-- A driver is offered an order BEFORE orders.driver_id is set, and the only
-- select policy for drivers was "auth.uid() = driver_id". So the offer card
-- could not load the order, and Accept updated zero rows (Postgres also
-- applies select policies to the rows an UPDATE can touch).
-- Safe to run more than once.

drop policy if exists "Drivers can view orders offered to them" on public.orders;
create policy "Drivers can view orders offered to them" on public.orders
  for select using (
    exists (select 1 from public.order_assignment_offers oao
            where oao.order_id = orders.id
              and oao.driver_id = auth.uid()
              and oao.status in ('OFFERED', 'ACCEPTED'))
  );

-- The assigned driver needs the drop-off address and the customer's contact,
-- only while the delivery is in progress.
drop policy if exists "Drivers can view addresses for active deliveries" on public.customer_addresses;
create policy "Drivers can view addresses for active deliveries" on public.customer_addresses
  for select using (
    exists (select 1 from public.orders o
            where o.delivery_address_id = customer_addresses.id
              and o.driver_id = auth.uid()
              and o.status in ('DRIVER_ASSIGNED', 'PICKED_UP'))
  );

drop policy if exists "Drivers can view customers for active deliveries" on public.customers;
create policy "Drivers can view customers for active deliveries" on public.customers
  for select using (
    exists (select 1 from public.orders o
            where o.customer_id = customers.id
              and o.driver_id = auth.uid()
              and o.status in ('DRIVER_ASSIGNED', 'PICKED_UP'))
  );
