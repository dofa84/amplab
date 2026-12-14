-- AMPLAB vendor API hub: schema + RLS.
create extension if not exists pgcrypto;
create schema if not exists app;

create or replace function app.claims() returns jsonb language sql stable as $$ select auth.jwt() $$;
create or replace function app.is_operator() returns boolean language sql stable as
  $$ select coalesce(auth.jwt()->>'app_role','') = 'operator' $$;
create or replace function app.claim_tenant() returns uuid language sql stable as
  $$ select case when auth.jwt()->>'app_role' = 'api_key' then nullif(auth.jwt()->>'tenant_id','')::uuid end $$;
grant usage on schema app to authenticated, anon, service_role;

create table tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  kind text not null check (kind in ('operator','customer')),
  created_at timestamptz not null default now()
);

create table operator_users (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique,
  email text not null unique,
  role text not null check (role in ('sales','admin')),
  created_at timestamptz not null default now()
);

create table factories (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (tenant_id, name)
);
create table lines (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants on delete cascade,
  factory_id uuid not null references factories on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (factory_id, name)
);
create table products (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants on delete cascade,
  code text not null,
  name text not null,
  created_at timestamptz not null default now(),
  unique (tenant_id, code)
);

create table vendors (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants on delete cascade,
  name text not null,
  website text,
  domain_norm text,
  name_norm text,
  industries text[] not null default '{}',
  categories text[] not null default '{}',
  main_products text,
  known_customers text,
  integration_methods text[] not null default '{unknown}',
  access_condition text not null default 'unknown' check (access_condition in ('public','partner','customer_account','unknown')),
  status text not null default 'review' check (status in ('review','contacting','promising','partner','dropped')),
  source text not null default 'manual' check (source in ('manual','auto_search')),
  source_url text,
  verified boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (integration_methods <@ array['rest','punchout','edi','file','none','unknown'])
);
create unique index vendors_domain_uq on vendors(tenant_id, domain_norm) where domain_norm is not null;
create index vendors_name_norm_idx on vendors(tenant_id, name_norm);

create table vendor_contacts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants on delete cascade,
  vendor_id uuid not null references vendors on delete cascade,
  name text, title text, email text, phone text, source_url text,
  created_at timestamptz not null default now()
);
create table contact_logs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants on delete cascade,
  vendor_id uuid not null references vendors on delete cascade,
  at timestamptz not null default now(),
  method text, author_email text, body text not null,
  next_action text, next_action_due date,
  created_at timestamptz not null default now()
);
create table vendor_status_history (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants on delete cascade,
  vendor_id uuid not null references vendors on delete cascade,
  from_status text, to_status text not null, changed_by text,
  at timestamptz not null default now()
);

create table vendor_apis (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants on delete cascade,
  vendor_id uuid not null references vendors on delete cascade,
  name text not null, description text, doc_url text,
  auth_type text not null default 'api_key' check (auth_type in ('api_key','oauth2','basic','other')),
  data_kind text,
  stage text not null default 'backlog' check (stage in ('backlog','dev','done')),
  created_at timestamptz not null default now()
);

create table connections (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants on delete cascade,
  factory_id uuid not null references factories on delete cascade,
  vendor_api_id uuid not null references vendor_apis on delete cascade,
  environment text not null default 'prod' check (environment in ('sandbox','prod')),
  status text not null default 'disconnected' check (status in ('disconnected','ok','error','paused')),
  simulated boolean not null default false,
  last_received_at timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);
create table connection_credentials (
  connection_id uuid primary key references connections on delete cascade,
  tenant_id uuid not null references tenants on delete cascade,
  api_key_enc text not null, secret_enc text not null,
  last4_key text not null, last4_secret text not null,
  expires_at date, rotated_at timestamptz not null default now()
);
create table connection_call_logs (
  id bigserial primary key,
  tenant_id uuid not null references tenants on delete cascade,
  connection_id uuid not null references connections on delete cascade,
  at timestamptz not null default now(),
  ok boolean not null, status_code int, latency_ms int, error text
);
create index call_logs_conn_at on connection_call_logs(connection_id, at desc);

create table defect_types (
  code text primary key,
  category text not null check (category in ('packaging','foreign','process','other')),
  name_ko text not null
);
create table vendor_defect_mappings (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references vendors on delete cascade,
  raw_code text not null,
  defect_code text not null references defect_types,
  unique (vendor_id, raw_code)
);

create table inspection_summaries (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants on delete cascade,
  factory_id uuid not null references factories on delete cascade,
  line_id uuid not null references lines on delete cascade,
  product_id uuid not null references products on delete cascade,
  lot text,
  period_start timestamptz not null, period_end timestamptz not null,
  total_inspected int not null check (total_inspected >= 0),
  total_defects int not null check (total_defects >= 0 and total_defects <= total_inspected),
  connection_id uuid not null references connections on delete cascade,
  simulated boolean not null default false,
  received_at timestamptz not null default now(),
  unique (connection_id, line_id, product_id, period_start)
);
create index summaries_lookup on inspection_summaries(tenant_id, factory_id, period_start);
create table inspection_summary_defects (
  id bigserial primary key,
  summary_id uuid not null references inspection_summaries on delete cascade,
  tenant_id uuid not null references tenants on delete cascade,
  defect_code text not null references defect_types,
  count int not null check (count >= 0),
  vendor_raw_code text
);
create index summary_defects_sid on inspection_summary_defects(summary_id);

create table api_keys (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants on delete cascade,
  name text not null, prefix text not null,
  key_hash text not null unique,
  scopes text[] not null default '{read:master,read:inspection}',
  revoked_at timestamptz, last_used_at timestamptz,
  call_count bigint not null default 0,
  created_at timestamptz not null default now()
);

create table search_keywords (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants on delete cascade,
  keyword text not null, active boolean not null default true,
  last_run_at timestamptz,
  created_at timestamptz not null default now(),
  unique (tenant_id, keyword)
);
create table search_runs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants on delete cascade,
  started_at timestamptz not null default now(), finished_at timestamptz,
  new_count int not null default 0, dup_count int not null default 0
);
create table vendor_discoveries (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants on delete cascade,
  run_id uuid references search_runs on delete set null,
  vendor_id uuid not null references vendors on delete cascade,
  keyword text, source_url text not null,
  found_at timestamptz not null default now()
);

create table audit_logs (
  id bigserial primary key,
  tenant_id uuid references tenants on delete cascade,
  actor text, action text not null, target text,
  at timestamptz not null default now()
);

-- RLS -------------------------------------------------------------------
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

do $$
declare t text;
begin
  foreach t in array array['tenants','operator_users','factories','lines','products','vendors','vendor_contacts',
    'contact_logs','vendor_status_history','vendor_apis','connections','connection_credentials','connection_call_logs',
    'defect_types','vendor_defect_mappings','inspection_summaries','inspection_summary_defects','api_keys',
    'search_keywords','search_runs','vendor_discoveries','audit_logs']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy operator_all on public.%I for all to authenticated using (app.is_operator()) with check (app.is_operator())', t);
  end loop;
  -- API keys may read only their own tenant's master + inspection data.
  foreach t in array array['factories','lines','products','inspection_summaries','inspection_summary_defects']
  loop
    execute format('create policy api_key_read on public.%I for select to authenticated using (tenant_id = app.claim_tenant())', t);
  end loop;
end $$;
create policy everyone_read on defect_types for select to authenticated, anon using (true);
