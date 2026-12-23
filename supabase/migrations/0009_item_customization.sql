-- Run this in the Supabase Dashboard: SQL Editor > New query
-- Builds on 0004_full_initial_schema.sql.
-- Item customization (variants + add-ons) using one generic model:
--   menu_option_groups : a question on an item ("Size", "Extras", "Spice level")
--   menu_options       : a choice inside a group, with a price delta
-- A variant is just a group with min_select = max_select = 1 ("Size": Half / Full).
-- An add-on group is optional (min_select = 0) with max_select > 1.
-- The final unit price = menu_items.price + sum(chosen option price_delta).

create table public.menu_option_groups (
  id uuid primary key default gen_random_uuid(),
  menu_item_id uuid not null references public.menu_items (id) on delete cascade,
  name text not null,
  min_select int not null default 0 check (min_select >= 0),
  max_select int not null default 1 check (max_select >= 1),
  display_order int not null default 0,
  created_at timestamptz not null default now(),
  check (min_select <= max_select)
);

create index idx_menu_option_groups_item on public.menu_option_groups (menu_item_id);

create table public.menu_options (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.menu_option_groups (id) on delete cascade,
  name text not null,
  price_delta numeric(10,2) not null default 0,
  is_available boolean not null default true,
  display_order int not null default 0,
  created_at timestamptz not null default now()
);

create index idx_menu_options_group on public.menu_options (group_id);

-- Snapshot of what the customer picked, so past orders keep their names and
-- prices even if the restaurant later edits or deletes the options.
-- Shape: [{ "group": "Size", "name": "Full", "price": 40 }, ...]
alter table public.order_items
  add column options jsonb not null default '[]'::jsonb;

-- ============================================================
-- RLS
-- ============================================================

alter table public.menu_option_groups enable row level security;
alter table public.menu_options enable row level security;

create policy "Option groups are publicly viewable" on public.menu_option_groups
  for select using (true);

create policy "Option groups are manageable by owner" on public.menu_option_groups
  for all using (
    exists (select 1 from public.menu_items mi
            join public.restaurants r on r.id = mi.restaurant_id
            where mi.id = menu_item_id and r.owner_id = auth.uid())
  ) with check (
    exists (select 1 from public.menu_items mi
            join public.restaurants r on r.id = mi.restaurant_id
            where mi.id = menu_item_id and r.owner_id = auth.uid())
  );

create policy "Options are publicly viewable" on public.menu_options
  for select using (true);

create policy "Options are manageable by owner" on public.menu_options
  for all using (
    exists (select 1 from public.menu_option_groups g
            join public.menu_items mi on mi.id = g.menu_item_id
            join public.restaurants r on r.id = mi.restaurant_id
            where g.id = group_id and r.owner_id = auth.uid())
  ) with check (
    exists (select 1 from public.menu_option_groups g
            join public.menu_items mi on mi.id = g.menu_item_id
            join public.restaurants r on r.id = mi.restaurant_id
            where g.id = group_id and r.owner_id = auth.uid())
  );
