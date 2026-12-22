-- Undina CRM foundation, phase 1
-- Additive only: does not drop existing customer/auth links or rewrite existing order flow.
-- Apply only after reviewing this script and taking a database backup.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create or replace function private.has_store_role(p_store_id uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    exists (
      select 1
      from public.stores s
      where s.id = p_store_id
        and s.owner_id = (select auth.uid())
        and 'owner' = any(p_roles)
    )
    or exists (
      select 1
      from public.store_members sm
      where sm.store_id = p_store_id
        and sm.user_id = (select auth.uid())
        and sm.role = any(p_roles)
    );
$$;

revoke all on function private.has_store_role(uuid, text[]) from public;
grant execute on function private.has_store_role(uuid, text[]) to authenticated;

create table if not exists public.store_members (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('director', 'sales_rep')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (store_id, user_id)
);

create index if not exists idx_store_members_user_store
  on public.store_members(user_id, store_id);

alter table public.store_members enable row level security;
grant select, insert, update, delete on public.store_members to authenticated;

drop policy if exists "store_members_select_company" on public.store_members;
create policy "store_members_select_company"
on public.store_members for select to authenticated
using (private.has_store_role(store_id, array['owner','director','sales_rep']));

drop policy if exists "store_members_owner_insert" on public.store_members;
create policy "store_members_owner_insert"
on public.store_members for insert to authenticated
with check (
  private.has_store_role(store_id, array['owner'])
  and created_by = (select auth.uid())
  and role in ('director','sales_rep')
);

drop policy if exists "store_members_owner_update" on public.store_members;
create policy "store_members_owner_update"
on public.store_members for update to authenticated
using (private.has_store_role(store_id, array['owner']))
with check (
  private.has_store_role(store_id, array['owner'])
  and role in ('director','sales_rep')
);

drop policy if exists "store_members_owner_delete" on public.store_members;
create policy "store_members_owner_delete"
on public.store_members for delete to authenticated
using (private.has_store_role(store_id, array['owner']));

alter table public.customers
  add column if not exists created_by uuid references auth.users(id) on delete set null,
  add column if not exists assigned_to uuid references auth.users(id) on delete set null,
  add column if not exists customer_status text not null default 'active'
    check (customer_status in ('new','active','inactive','lost','review')),
  add column if not exists last_contact_at timestamptz;

create index if not exists idx_customers_store_assigned
  on public.customers(store_id, assigned_to);

update public.customers
set created_by = id,
    assigned_to = coalesce(assigned_to, (select s.owner_id from public.stores s where s.id = customers.store_id))
where created_by is null or assigned_to is null;

create or replace function private.guard_customer_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.assigned_to is distinct from old.assigned_to
     and not private.has_store_role(new.store_id, array['owner','director']) then
    raise exception 'Только владелец или руководитель может менять ответственного клиента';
  end if;
  return new;
end;
$$;

revoke all on function private.guard_customer_assignment() from public;

drop trigger if exists trg_guard_customer_assignment on public.customers;
create trigger trg_guard_customer_assignment
before update on public.customers
for each row execute function private.guard_customer_assignment();

drop policy if exists "crm_staff_read_customers" on public.customers;
create policy "crm_staff_read_customers"
on public.customers for select to authenticated
using (private.has_store_role(store_id, array['owner','director','sales_rep']));

drop policy if exists "crm_staff_update_customers" on public.customers;
create policy "crm_staff_update_customers"
on public.customers for update to authenticated
using (private.has_store_role(store_id, array['owner','director','sales_rep']))
with check (private.has_store_role(store_id, array['owner','director','sales_rep']));

alter table public.orders
  add column if not exists created_by uuid references auth.users(id) on delete set null,
  add column if not exists sales_rep_id uuid references auth.users(id) on delete set null;

update public.orders o
set sales_rep_id = c.assigned_to
from public.customers c
where o.customer_id = c.id
  and o.sales_rep_id is null;

create index if not exists idx_orders_store_sales_rep_created
  on public.orders(store_id, sales_rep_id, created_at desc);

drop policy if exists "crm_staff_read_orders" on public.orders;
create policy "crm_staff_read_orders"
on public.orders for select to authenticated
using (private.has_store_role(store_id, array['owner','director','sales_rep']));

drop policy if exists "crm_staff_read_order_items" on public.order_items;
create policy "crm_staff_read_order_items"
on public.order_items for select to authenticated
using (
  exists (
    select 1 from public.orders o
    where o.id = order_items.order_id
      and private.has_store_role(o.store_id, array['owner','director','sales_rep'])
  )
);

drop policy if exists "crm_staff_read_products" on public.products;
create policy "crm_staff_read_products"
on public.products for select to authenticated
using (private.has_store_role(store_id, array['owner','director','sales_rep']));

drop policy if exists "crm_staff_read_categories" on public.categories;
create policy "crm_staff_read_categories"
on public.categories for select to authenticated
using (private.has_store_role(store_id, array['owner','director','sales_rep']));

drop policy if exists "crm_staff_read_customer_prices" on public.customer_prices;
create policy "crm_staff_read_customer_prices"
on public.customer_prices for select to authenticated
using (
  exists (
    select 1 from public.customers c
    where c.id = customer_prices.customer_id
      and private.has_store_role(c.store_id, array['owner','director','sales_rep'])
  )
);

create table if not exists public.customer_activities (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  customer_id uuid not null,
  created_by uuid not null references auth.users(id) on delete restrict,
  activity_type text not null check (activity_type in ('call','visit','message','offer','order_note','other')),
  title text not null,
  body text,
  created_at timestamptz not null default now(),
  constraint customer_activities_customer_fk
    foreign key (store_id, customer_id)
    references public.customers(store_id, id) on delete cascade
);

create index if not exists idx_customer_activities_customer_date
  on public.customer_activities(store_id, customer_id, created_at desc);

alter table public.customer_activities enable row level security;
grant select, insert on public.customer_activities to authenticated;

create policy "crm_staff_read_customer_activities"
on public.customer_activities for select to authenticated
using (private.has_store_role(store_id, array['owner','director','sales_rep']));

create policy "crm_staff_add_customer_activities"
on public.customer_activities for insert to authenticated
with check (
  private.has_store_role(store_id, array['owner','director','sales_rep'])
  and created_by = (select auth.uid())
);

create table if not exists public.sales_tasks (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  customer_id uuid,
  assigned_to uuid not null references auth.users(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete restrict,
  title text not null,
  description text,
  due_at timestamptz,
  status text not null default 'open' check (status in ('open','in_progress','done','cancelled')),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint sales_tasks_customer_fk
    foreign key (store_id, customer_id)
    references public.customers(store_id, id) on delete set null
);

create index if not exists idx_sales_tasks_assignee_due
  on public.sales_tasks(store_id, assigned_to, status, due_at);

alter table public.sales_tasks enable row level security;
grant select, insert, update on public.sales_tasks to authenticated;

create policy "crm_staff_read_sales_tasks"
on public.sales_tasks for select to authenticated
using (private.has_store_role(store_id, array['owner','director','sales_rep']));

create policy "crm_staff_create_sales_tasks"
on public.sales_tasks for insert to authenticated
with check (
  private.has_store_role(store_id, array['owner','director','sales_rep'])
  and created_by = (select auth.uid())
  and (
    assigned_to = (select auth.uid())
    or private.has_store_role(store_id, array['owner','director'])
  )
);

create policy "crm_assignee_or_director_update_tasks"
on public.sales_tasks for update to authenticated
using (
  private.has_store_role(store_id, array['owner','director'])
  or assigned_to = (select auth.uid())
)
with check (
  private.has_store_role(store_id, array['owner','director','sales_rep'])
  and (
    assigned_to = (select auth.uid())
    or private.has_store_role(store_id, array['owner','director'])
  )
);

create table if not exists public.order_events (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  event_type text not null,
  old_status text,
  new_status text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_order_events_order_date
  on public.order_events(order_id, created_at desc);

alter table public.order_events enable row level security;
grant select on public.order_events to authenticated;

create policy "crm_staff_read_order_events"
on public.order_events for select to authenticated
using (private.has_store_role(store_id, array['owner','director','sales_rep']));

create or replace function private.capture_order_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.order_events(store_id, order_id, actor_id, event_type, new_status)
    values (new.store_id, new.id, (select auth.uid()), 'created', new.status);
  elsif new.status is distinct from old.status then
    insert into public.order_events(store_id, order_id, actor_id, event_type, old_status, new_status)
    values (new.store_id, new.id, (select auth.uid()), 'status_changed', old.status, new.status);
  end if;
  return new;
end;
$$;

revoke all on function private.capture_order_event() from public;

drop trigger if exists trg_capture_order_event on public.orders;
create trigger trg_capture_order_event
after insert or update of status on public.orders
for each row execute function private.capture_order_event();

-- Existing orders and customer records remain in place.
-- Customer self-registration still uses the legacy auth.users-linked ID in phase 1.
-- Independent CRM customer IDs, employee invitations, and staff-created orders are phase 2.
