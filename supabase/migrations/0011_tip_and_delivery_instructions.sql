-- Run this in the Supabase Dashboard: SQL Editor > New query
-- Builds on 0004 (orders) and 0010 (driver payout trigger).
--   orders.tip                  : optional tip for the delivery partner (paid out in full)
--   orders.delivery_instructions: note for the driver ("don't ring the bell").
--                                 The existing special_instructions column stays as the
--                                 note for the restaurant ("less spicy").

alter table public.orders
  add column tip numeric(10,2) not null default 0 check (tip >= 0 and tip <= 1000),
  add column delivery_instructions text check (char_length(delivery_instructions) <= 300);

-- The payout the driver earns is now the delivery fee plus the whole tip.
create or replace function public.create_driver_payout_on_delivery()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if new.status = 'DELIVERED' and old.status is distinct from 'DELIVERED' then
    insert into public.driver_payouts (driver_id, order_id, amount)
    values (new.driver_id, new.id, new.delivery_fee + new.tip)
    on conflict (order_id) do nothing;
  end if;
  return new;
end;
$$;
