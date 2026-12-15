-- Credentials the hub holds on a customer's behalf to call that customer's vendor systems
-- (the upstream side of the hub's MCP role). Secrets are AES-256-GCM encrypted by the app; only masks are readable.
create table customer_credentials (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants on delete cascade,
  customer_id uuid not null references customers on delete cascade,
  vendor_name text not null,
  environment text not null default 'prod' check (environment in ('prod','sandbox')),
  auth_type text not null check (auth_type in ('api_key','key_secret','oauth2','basic')),
  base_url text check (base_url like 'https://%'),
  token_url text check (token_url like 'https://%'),
  scopes text,
  key_enc text not null, key_masked text not null,
  secret_enc text, secret_masked text,
  expires_at date,
  consent_at date not null, consent_by text,
  memo text,
  status text not null default 'active' check (status in ('active','revoked')),
  created_by text, created_at timestamptz not null default now(),
  rotated_at timestamptz, revoked_at timestamptz
);
create index customer_credentials_cust on customer_credentials (customer_id);
alter table customer_credentials enable row level security;
create policy operator_all on customer_credentials for all to authenticated using (app.is_operator()) with check (app.is_operator());
grant select, insert, update, delete on customer_credentials to authenticated, service_role;
