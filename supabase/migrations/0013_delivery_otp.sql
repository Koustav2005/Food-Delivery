-- Run this in the Supabase Dashboard: SQL Editor > New query
-- Builds on 0004 (orders) and 0010 (driver transition trigger).
-- Delivery OTP: every order gets a 4-digit code the CUSTOMER can see. The driver
-- must type it in to mark the order DELIVERED, proving the food reached the customer.
--
-- The code lives in its own table (not a column on `orders`) because drivers are
-- allowed to read the orders they deliver; a column there would show them the code.

create table public.order_delivery_otps (
  order_id uuid primary key references public.orders (id) on delete cascade,
  otp text not null check (otp ~ '^[0-9]{4}$'),
  failed_attempts int not null default 0,
  created_at timestamptz not null default now()
);

alter table public.order_delivery_otps enable row level security;

-- Only the customer who placed the order can read its code. No insert/update/delete
-- policies: rows are written only by the security-definer functions below.
create policy "Customers can view their own delivery OTP" on public.order_delivery_otps
  for select using (
    exists (select 1 from public.orders o
            where o.id = order_id and o.customer_id = auth.uid())
  );

-- ------------------------------------------------------------
-- Generate a code for every new order (cryptographically random).
-- ------------------------------------------------------------
create or replace function public.create_delivery_otp()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.order_delivery_otps (order_id, otp)
  values (
    new.id,
    lpad(
      (('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::bit(32)::bigint % 10000)::text,
      4, '0'
    )
  )
  on conflict (order_id) do nothing;
  return new;
end;
$$;

create trigger create_delivery_otp
  after insert on public.orders
  for each row execute procedure public.create_delivery_otp();

-- Orders already in flight when this migration runs get a code too.
insert into public.order_delivery_otps (order_id, otp)
select o.id,
       lpad((('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::bit(32)::bigint % 10000)::text, 4, '0')
from public.orders o
where o.status not in ('DELIVERED', 'CANCELLED')
on conflict (order_id) do nothing;

-- ------------------------------------------------------------
-- The ONLY way for a driver to finish a delivery.
-- Returns jsonb instead of raising on a wrong code, so the failed-attempt
-- counter is saved (an exception would roll the increment back).
-- ------------------------------------------------------------
create or replace function public.complete_delivery(p_order_id uuid, p_otp text)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_row public.order_delivery_otps%rowtype;
  c_max_attempts constant int := 5;
begin
  select * into v_order from public.orders where id = p_order_id for update;

  if not found or v_order.driver_id is distinct from auth.uid() then
    return jsonb_build_object('ok', false, 'reason', 'This is not your order.');
  end if;

  if v_order.status <> 'PICKED_UP' then
    return jsonb_build_object('ok', false, 'reason', 'Order is not out for delivery.');
  end if;

  select * into v_row from public.order_delivery_otps where order_id = p_order_id for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'No delivery code exists for this order. Contact support.');
  end if;

  if v_row.failed_attempts >= c_max_attempts then
    return jsonb_build_object('ok', false, 'reason', 'Too many wrong codes. Contact support to complete this delivery.', 'locked', true);
  end if;

  if p_otp is distinct from v_row.otp then
    update public.order_delivery_otps
      set failed_attempts = failed_attempts + 1
      where order_id = p_order_id;
    return jsonb_build_object(
      'ok', false,
      'reason', 'Incorrect code. Ask the customer to check their app.',
      'attempts_left', c_max_attempts - (v_row.failed_attempts + 1)
    );
  end if;

  -- Tell the transition trigger this DELIVERED update has passed the OTP check.
  perform set_config('app.otp_verified', p_order_id::text, true);

  update public.orders
    set status = 'DELIVERED', delivered_at = now()
    where id = p_order_id;

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.complete_delivery(uuid, text) to authenticated;

-- ------------------------------------------------------------
-- Block every other route to DELIVERED for signed-in users.
-- (Service-role callers have auth.uid() = null; the backend does its own OTP check.)
-- Re-creates the 0010 function with one extra rule in the PICKED_UP branch.
-- ------------------------------------------------------------
create or replace function public.enforce_driver_order_transition()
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

  if old.status not in ('READY', 'DRIVER_ASSIGNED', 'PICKED_UP') then
    return new;
  end if;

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
      -- New: a signed-in driver must have gone through complete_delivery().
      if auth.uid() is not null
         and coalesce(current_setting('app.otp_verified', true), '') <> new.id::text then
        raise exception 'Delivery OTP required: use complete_delivery()';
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
