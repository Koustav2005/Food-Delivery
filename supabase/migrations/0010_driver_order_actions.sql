-- Run this in the Supabase Dashboard: SQL Editor > New query
-- Builds on 0004_full_initial_schema.sql (orders) and
-- 0005_driver_portal_schema.sql (order_assignment_offers, driver_payouts).
-- Adds what's needed for the driver portal's order actions: accept an
-- offered assignment, mark picked up, mark delivered.
--
-- Mirrors 0006_restaurant_order_actions.sql's pattern for the driver leg of
-- the flow: enforces the legal READY -> DRIVER_ASSIGNED -> PICKED_UP ->
-- DELIVERED transitions, requires the caller to be the offered/assigned
-- driver, and leaves CANCELLED pass-through untouched.
--
-- Also closes gaps left open by 0005:
--  1. The orders update policy only let an *already-assigned* driver update
--     a row (auth.uid() = driver_id), so a driver could never self-assign on
--     READY -> DRIVER_ASSIGNED in the first place -- widened to also allow a
--     driver with an ACCEPTED offer on that order.
--  2. order_assignment_offers had no insert policy at all. There's no
--     "dispatcher" identity in the schema to write a meaningful RLS check
--     against, so this adds a security-definer dispatch function instead of
--     a blanket insert policy -- it authorizes the order's restaurant owner
--     or the service role, and validates order/driver state before writing.
--  3. driver_payouts is select-only for the driver by design; a PENDING
--     payout row is now auto-inserted by trigger when an order reaches
--     DELIVERED, using delivery_fee as the driver's earning for that order.

-- ============================================================
-- DRIVER ORDER STATUS TRANSITIONS
-- ============================================================

create function public.enforce_driver_order_transition()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  has_accepted_offer boolean;
begin
  if new.status = old.status then
    return new;
  end if;

  -- Only READY / DRIVER_ASSIGNED / PICKED_UP are the driver's to validate
  -- here; everything else is another part of the system.
  if old.status not in ('READY', 'DRIVER_ASSIGNED', 'PICKED_UP') then
    return new;
  end if;

  -- Cancellation is allowed through from any of these states without
  -- restriction here.
  if new.status = 'CANCELLED' then
    return new;
  end if;

  if old.status = 'READY' then
    if new.status = 'DRIVER_ASSIGNED' then
      select exists (
        select 1 from public.order_assignment_offers oao
        where oao.order_id = new.id
          and oao.driver_id = auth.uid()
          and oao.status = 'ACCEPTED'
      ) into has_accepted_offer;

      if not has_accepted_offer then
        raise exception 'Only a driver with an accepted offer can be assigned to this order';
      end if;
      new.driver_id := auth.uid();
    else
      raise exception 'Invalid status transition from READY to %', new.status;
    end if;
    return new;
  end if;

  if old.status = 'DRIVER_ASSIGNED' then
    if new.status = 'PICKED_UP' then
      if auth.uid() != old.driver_id then
        raise exception 'Only the assigned driver can mark an order as picked up';
      end if;
      new.picked_up_at := coalesce(new.picked_up_at, now());
    else
      raise exception 'Invalid status transition from DRIVER_ASSIGNED to %', new.status;
    end if;
    return new;
  end if;

  if old.status = 'PICKED_UP' then
    if new.status = 'DELIVERED' then
      if auth.uid() != old.driver_id then
        raise exception 'Only the assigned driver can mark an order as delivered';
      end if;
      new.delivered_at := coalesce(new.delivered_at, now());
    else
      raise exception 'Invalid status transition from PICKED_UP to %', new.status;
    end if;
    return new;
  end if;

  return new;
end;
$$;

create trigger enforce_driver_order_transition
  before update on public.orders
  for each row execute procedure public.enforce_driver_order_transition();

-- ============================================================
-- AUTO-CREATE PAYOUT ON DELIVERY
-- ============================================================

create function public.create_driver_payout_on_delivery()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if new.status = 'DELIVERED' and old.status is distinct from 'DELIVERED' then
    insert into public.driver_payouts (driver_id, order_id, amount)
    values (new.driver_id, new.id, new.delivery_fee)
    on conflict (order_id) do nothing;
  end if;
  return new;
end;
$$;

create trigger create_driver_payout_on_delivery
  after update on public.orders
  for each row execute procedure public.create_driver_payout_on_delivery();

-- ============================================================
-- RLS: let a driver with an accepted offer update an unassigned order
-- ============================================================

drop policy "Orders are updatable by participants" on public.orders;

create policy "Orders are updatable by participants" on public.orders
  for update using (
    auth.uid() = customer_id
    or auth.uid() = driver_id
    or exists (select 1 from public.restaurants r
               where r.id = restaurant_id and r.owner_id = auth.uid())
    or exists (select 1 from public.order_assignment_offers oao
               where oao.order_id = orders.id
                 and oao.driver_id = auth.uid()
                 and oao.status = 'ACCEPTED')
  );

-- ============================================================
-- DISPATCH: security-definer function to create OFFERED rows
-- ============================================================

create function public.offer_order_to_driver(p_order_id uuid, p_driver_id uuid)
returns public.order_assignment_offers
language plpgsql
security definer set search_path = public
as $$
declare
  v_offer public.order_assignment_offers;
  v_is_dispatcher boolean;
begin
  select exists (
    select 1 from public.orders o
    join public.restaurants r on r.id = o.restaurant_id
    where o.id = p_order_id and r.owner_id = auth.uid()
  ) into v_is_dispatcher;

  if not (auth.role() = 'service_role' or v_is_dispatcher) then
    raise exception 'Not authorized to dispatch order %', p_order_id;
  end if;

  if not exists (select 1 from public.orders where id = p_order_id and status = 'READY') then
    raise exception 'Order % is not ready for dispatch', p_order_id;
  end if;

  if not exists (select 1 from public.drivers where id = p_driver_id and is_online = true) then
    raise exception 'Driver % is not online', p_driver_id;
  end if;

  insert into public.order_assignment_offers (order_id, driver_id)
  values (p_order_id, p_driver_id)
  on conflict (order_id, driver_id) do update
    set status = 'OFFERED', offered_at = now(), responded_at = null
  returning * into v_offer;

  return v_offer;
end;
$$;

grant execute on function public.offer_order_to_driver(uuid, uuid) to authenticated, service_role;
