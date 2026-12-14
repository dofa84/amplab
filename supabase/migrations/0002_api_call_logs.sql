-- Calls made with self-API keys (판틀 AI → hub), for the 자체 API 관리 screen.
create table api_call_logs (
  id bigserial primary key,
  api_key_id uuid not null references api_keys on delete cascade,
  tenant_id uuid not null references tenants on delete cascade,
  endpoint text not null,
  created_at timestamptz not null default now()
);
create index api_call_logs_key_time on api_call_logs (api_key_id, created_at desc);
create index api_call_logs_time on api_call_logs (created_at desc);
alter table api_call_logs enable row level security;
create policy operator_all on api_call_logs for all to authenticated using (app.is_operator()) with check (app.is_operator());
grant select, insert, update, delete on api_call_logs to authenticated, service_role;
grant usage, select on sequence api_call_logs_id_seq to authenticated, service_role;
