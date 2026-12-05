-- Simulación mínima: Supabase + hub_records como en producción (columnas y checks).
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth;
create table auth.users (id uuid primary key, email text);
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claims', true)::json ->> 'sub', '')::uuid $$;
insert into auth.users values ('9869acf8-1946-430d-a74d-41e1ee40cfde', 'owner@example.test');
create table public.hub_records (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
  domain text not null check (domain = any (array['personal','work','body','money','learning','news','system'])),
  record_type text not null check (record_type ~ '^[a-z][a-z0-9_]{0,63}$'), title text, status text,
  occurred_at timestamptz not null default now(), payload jsonb not null default '{}' check (jsonb_typeof(payload) = 'object'),
  source text not null default 'manual' check (source = any (array['manual','capture','import','automation','ai_draft'])),
  confidence numeric, requires_review boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
alter table public.hub_records enable row level security;
-- Datos reales que NO se pueden tocar
insert into public.hub_records (owner_id, domain, record_type, title, payload, source) values
 ('9869acf8-1946-430d-a74d-41e1ee40cfde','money','bank_tx','Albert Heijn','{"amount":-23.4}','import'),
 ('9869acf8-1946-430d-a74d-41e1ee40cfde','money','zzp_invoice','NOD-CLI-2026-001','{"total":500}','manual');
