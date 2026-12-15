-- 고객사 관리: food factories Pantl sells to, tracked through the funnel MQL → SAL → SQL → won/lost.
create table customers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants on delete cascade,
  name text not null, name_norm text not null, website text,
  stage text not null default 'mql' check (stage in ('mql','sal','sql','won','lost')),
  main_items text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (tenant_id, name_norm)
);
create table customer_contacts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants on delete cascade,
  customer_id uuid not null references customers on delete cascade,
  slot smallint not null check (slot in (1,2)),
  name text, title text, email text, phone text,
  unique (customer_id, slot)
);
create table customer_logs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants on delete cascade,
  customer_id uuid not null references customers on delete cascade,
  at timestamptz not null default now(),
  method text not null default 'other' check (method in ('email','call','meeting','other')),
  body text not null, next_action text, next_action_due date, author_email text
);
create table customer_stage_history (
  id bigserial primary key,
  tenant_id uuid not null references tenants on delete cascade,
  customer_id uuid not null references customers on delete cascade,
  from_stage text, to_stage text not null, changed_by text, at timestamptz not null default now()
);
create table customer_vendors (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants on delete cascade,
  customer_id uuid not null references customers on delete cascade,
  vendor_name text not null, created_at timestamptz not null default now(),
  unique (customer_id, vendor_name)
);
create index customer_logs_cust on customer_logs (customer_id, at desc);
do $$ declare t text; begin
  foreach t in array array['customers','customer_contacts','customer_logs','customer_stage_history','customer_vendors'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy operator_all on public.%I for all to authenticated using (app.is_operator()) with check (app.is_operator())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated, service_role', t);
  end loop;
end $$;
grant usage, select on sequence customer_stage_history_id_seq to authenticated, service_role;
