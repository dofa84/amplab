-- Where the twice-weekly vendor search looks (Google by default, plus sites the operator adds).
create table search_sources (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants on delete cascade,
  name text not null,
  kind text not null check (kind in ('template','site')),
  url_template text not null check (url_template like 'https://%' or url_template like 'http://%'),
  active boolean not null default true,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  unique (tenant_id, name)
);
alter table search_sources enable row level security;
create policy operator_all on search_sources for all to authenticated using (app.is_operator()) with check (app.is_operator());
grant select, insert, update, delete on search_sources to authenticated, service_role;
