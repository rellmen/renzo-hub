-- Rise Desk · capa compartida Renzo + Claude + ChatGPT (tareas, feed y registro de actividad)
-- Proyecto: Renzo Hub (mgncykyrhavpepfggmng). Solo aditiva: crea objetos nuevos, no toca tablas,
-- funciones, políticas ni datos existentes (hub_records, hub_user_state, news_briefs… quedan igual).
--
-- Contenido
--   public.hub_tasks          tareas con dueño (renzo | claude | chatgpt), archivado lógico
--   public.hub_feed_items     noticias, empleos, ZZP, informes cortos publicados por agentes
--   public.hub_agent_runs     idempotencia por ejecución (actor + run_key)
--   public.hub_activity_log   registro append-only: autor, fecha, operación, registro afectado, cambios
--   schema hub_agent          funciones que usan los agentes (única vía de escritura automatizada)
--   role hub_agent            rol sin privilegios sobre tablas; solo EXECUTE en hub_agent.*
--
-- Uso por un agente (ChatGPT / Claude) a través del conector Supabase:
--   begin; set local role hub_agent; select hub_agent.task_upsert('{...}'::jsonb); commit;
-- Contrato completo: docs/AGENT-PROTOCOL.md

begin;

-- ---------------------------------------------------------------------------------------------
-- Rol y esquema de agentes
-- ---------------------------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'hub_agent') then
    create role hub_agent nologin noinherit;
  end if;
end $$;

-- postgres (el usuario del conector) puede hacer SET ROLE hub_agent, sin heredar nada de él.
do $$
begin
  execute 'grant hub_agent to postgres with set true, inherit false';
exception when others then
  -- Postgres < 16 no admite WITH SET/INHERIT: concesión simple equivalente para SET ROLE.
  execute 'grant hub_agent to postgres';
end $$;

create schema if not exists hub_agent;
revoke all on schema hub_agent from public;
grant usage on schema hub_agent to hub_agent;

-- ---------------------------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------------------------
create table public.hub_tasks (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references auth.users (id) on delete cascade,
  title         text not null check (char_length(btrim(title)) between 1 and 300),
  details       text check (details is null or char_length(details) <= 5000),
  assignee      text not null default 'renzo' check (assignee in ('renzo', 'claude', 'chatgpt')),
  status        text not null default 'todo' check (status in ('todo', 'doing', 'waiting', 'done')),
  priority      smallint not null default 3 check (priority between 1 and 4),
  due_date      date,
  project       text check (project is null or char_length(project) <= 80),
  source        text not null default 'manual' check (source in ('manual', 'claude', 'chatgpt', 'automation')),
  source_ref    text check (source_ref is null or char_length(source_ref) <= 300),
  dedupe_key    text check (dedupe_key is null or char_length(dedupe_key) between 1 and 200),
  created_by    text not null default 'renzo' check (created_by in ('renzo', 'claude', 'chatgpt', 'automation', 'system')),
  updated_by    text not null default 'renzo' check (updated_by in ('renzo', 'claude', 'chatgpt', 'automation', 'system')),
  owner_edited  boolean not null default false,
  version       integer not null default 1,
  completed_at  timestamptz,
  archived_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint hub_tasks_dedupe_unique unique (owner_id, dedupe_key)
);
create index hub_tasks_open_idx on public.hub_tasks (owner_id, assignee, status, priority, due_date) where archived_at is null;
create index hub_tasks_updated_idx on public.hub_tasks (owner_id, updated_at desc);

create table public.hub_feed_items (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references auth.users (id) on delete cascade,
  kind          text not null check (kind in ('news', 'job', 'zzp', 'freelance', 'report', 'note')),
  title         text not null check (char_length(btrim(title)) between 1 and 300),
  summary       text check (summary is null or char_length(summary) <= 2000),
  body_md       text check (body_md is null or char_length(body_md) <= 20000),
  url           text check (url is null or (url ~* '^https?://' and char_length(url) <= 2000)),
  source_name   text check (source_name is null or char_length(source_name) <= 120),
  topic         text check (topic is null or char_length(topic) <= 80),
  tags          text[] not null default '{}' check (cardinality(tags) <= 12),
  relevance     smallint check (relevance is null or relevance between 0 and 100),
  published_at  timestamptz,
  feed_date     date not null default ((now() at time zone 'Europe/Amsterdam')::date),
  dedupe_key    text not null check (char_length(dedupe_key) between 1 and 200),
  run_key       text check (run_key is null or char_length(run_key) <= 200),
  created_by    text not null default 'renzo' check (created_by in ('renzo', 'claude', 'chatgpt', 'automation', 'system')),
  updated_by    text not null default 'renzo' check (updated_by in ('renzo', 'claude', 'chatgpt', 'automation', 'system')),
  version       integer not null default 1,
  read_at       timestamptz,
  saved_at      timestamptz,
  archived_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint hub_feed_dedupe_unique unique (owner_id, dedupe_key)
);
create index hub_feed_list_idx on public.hub_feed_items (owner_id, kind, feed_date desc, created_at desc) where archived_at is null;

create table public.hub_agent_runs (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references auth.users (id) on delete cascade,
  actor         text not null check (actor in ('claude', 'chatgpt', 'automation')),
  operation     text not null check (char_length(operation) <= 40),
  run_key       text not null check (char_length(run_key) between 1 and 200),
  result        jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now(),
  constraint hub_agent_runs_unique unique (owner_id, actor, operation, run_key)
);
create index hub_agent_runs_recent_idx on public.hub_agent_runs (owner_id, actor, created_at desc);

create table public.hub_activity_log (
  id            bigint generated always as identity primary key,
  owner_id      uuid not null references auth.users (id) on delete cascade,
  actor         text not null check (actor in ('renzo', 'claude', 'chatgpt', 'automation', 'system')),
  operation     text not null check (operation in ('insert', 'update', 'status', 'archive', 'restore', 'publish_run')),
  table_name    text not null check (table_name in ('hub_tasks', 'hub_feed_items', 'hub_agent_runs')),
  record_id     uuid not null,
  changes       jsonb not null default '{}'::jsonb,
  request_ref   text,
  occurred_at   timestamptz not null default now()
);
create index hub_activity_owner_idx on public.hub_activity_log (owner_id, occurred_at desc);
create index hub_activity_record_idx on public.hub_activity_log (record_id, occurred_at desc);

-- ---------------------------------------------------------------------------------------------
-- Funciones de apoyo (triggers). search_path vacío y nombres cualificados.
-- ---------------------------------------------------------------------------------------------

-- Autor de la operación: el agente lo fija con set_config('hub.actor', …, true) dentro de su
-- transacción (solo desde funciones hub_agent.*). Sin eso, una sesión con usuario es Renzo.
create or replace function public.hub_current_actor() returns text
language sql stable set search_path = '' as $$
  select coalesce(
    nullif(current_setting('hub.actor', true), ''),
    case when auth.uid() is not null then 'renzo' else 'system' end
  );
$$;

create or replace function public.hub_before_write() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_actor text := public.hub_current_actor();
begin
  if tg_op = 'INSERT' then
    new.created_by := v_actor;
    new.updated_by := v_actor;
    new.version := 1;
    new.created_at := now();
    new.updated_at := now();
    if tg_table_name = 'hub_tasks' then
      if v_actor = 'renzo' then new.source := 'manual'; new.owner_edited := true; end if;
      if new.status = 'done' then new.completed_at := coalesce(new.completed_at, now()); end if;
    end if;
    return new;
  end if;

  -- UPDATE
  if new.owner_id is distinct from old.owner_id or new.id is distinct from old.id
     or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
    raise exception 'hub: owner_id, id, created_by y created_at no se pueden cambiar' using errcode = '42501';
  end if;
  new.updated_by := v_actor;
  new.updated_at := now();
  new.version := old.version + 1;
  if tg_table_name = 'hub_tasks' then
    if v_actor = 'renzo' and (new.title, new.details, new.assignee, new.priority, new.due_date, new.project)
       is distinct from (old.title, old.details, old.assignee, old.priority, old.due_date, old.project) then
      new.owner_edited := true;
    elsif v_actor <> 'renzo' then
      new.owner_edited := old.owner_edited;  -- solo Renzo puede marcarlo
    end if;
    if new.status = 'done' and old.status <> 'done' then new.completed_at := now(); end if;
    if new.status <> 'done' then new.completed_at := null; end if;
  end if;
  return new;
end $$;

create or replace function public.hub_block_delete() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Archivado lógico: nunca borrado físico desde la app ni desde agentes.
  -- Purga excepcional solo por el propietario de la base con: set local hub.allow_purge = 'on';
  if current_setting('hub.allow_purge', true) = 'on' and current_user in ('postgres', 'supabase_admin') then
    return old;
  end if;
  raise exception 'hub: borrado físico no permitido en %; usa archived_at', tg_table_name using errcode = '42501';
end $$;

create or replace function public.hub_log_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
  v_new jsonb := to_jsonb(new);
  v_changes jsonb := '{}'::jsonb;
  v_op text;
  k text;
begin
  for k in select jsonb_object_keys(v_new) loop
    if k in ('updated_at', 'version', 'updated_by', 'created_at', 'owner_id', 'id', 'body_md') then continue; end if;
    if tg_op = 'INSERT' then
      if v_new -> k is not null and v_new -> k <> 'null'::jsonb then v_changes := v_changes || jsonb_build_object(k, v_new -> k); end if;
    elsif (v_old -> k) is distinct from (v_new -> k) then
      v_changes := v_changes || jsonb_build_object(k, jsonb_build_array(v_old -> k, v_new -> k));
    end if;
  end loop;
  if tg_op = 'UPDATE' and v_changes = '{}'::jsonb then return null; end if;

  v_op := case
    when tg_op = 'INSERT' then 'insert'
    when (v_old ->> 'archived_at') is null and (v_new ->> 'archived_at') is not null then 'archive'
    when (v_old ->> 'archived_at') is not null and (v_new ->> 'archived_at') is null then 'restore'
    when tg_table_name = 'hub_tasks' and (v_old ->> 'status') is distinct from (v_new ->> 'status') then 'status'
    else 'update' end;

  insert into public.hub_activity_log (owner_id, actor, operation, table_name, record_id, changes, request_ref)
  values (new.owner_id, public.hub_current_actor(), v_op, tg_table_name, new.id, v_changes,
          nullif(current_setting('hub.request_ref', true), ''));
  return null;
end $$;

create or replace function public.hub_activity_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'hub: el registro de actividad es de solo inserción' using errcode = '42501';
end $$;

create trigger hub_tasks_before_write before insert or update on public.hub_tasks
  for each row execute function public.hub_before_write();
create trigger hub_tasks_log after insert or update on public.hub_tasks
  for each row execute function public.hub_log_change();
create trigger hub_tasks_no_delete before delete on public.hub_tasks
  for each row execute function public.hub_block_delete();

create trigger hub_feed_before_write before insert or update on public.hub_feed_items
  for each row execute function public.hub_before_write();
create trigger hub_feed_log after insert or update on public.hub_feed_items
  for each row execute function public.hub_log_change();
create trigger hub_feed_no_delete before delete on public.hub_feed_items
  for each row execute function public.hub_block_delete();

create trigger hub_runs_no_delete before delete on public.hub_agent_runs
  for each row execute function public.hub_block_delete();
create trigger hub_activity_no_update before update or delete on public.hub_activity_log
  for each row execute function public.hub_activity_append_only();

-- ---------------------------------------------------------------------------------------------
-- RLS y permisos de la app (usuario autenticado = Renzo). Sin DELETE para nadie.
-- ---------------------------------------------------------------------------------------------
alter table public.hub_tasks enable row level security;
alter table public.hub_feed_items enable row level security;
alter table public.hub_agent_runs enable row level security;
alter table public.hub_activity_log enable row level security;

revoke all on public.hub_tasks, public.hub_feed_items, public.hub_agent_runs, public.hub_activity_log from public, anon, authenticated;
revoke all on sequence public.hub_activity_log_id_seq from public, anon, authenticated;

create policy hub_tasks_select_own on public.hub_tasks for select to authenticated
  using (owner_id = (select auth.uid()));
create policy hub_tasks_insert_own on public.hub_tasks for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy hub_tasks_update_own on public.hub_tasks for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
grant select, insert on public.hub_tasks to authenticated;
grant update (title, details, assignee, status, priority, due_date, project, archived_at) on public.hub_tasks to authenticated;

create policy hub_feed_select_own on public.hub_feed_items for select to authenticated
  using (owner_id = (select auth.uid()));
create policy hub_feed_update_own on public.hub_feed_items for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
grant select on public.hub_feed_items to authenticated;
grant update (read_at, saved_at, archived_at) on public.hub_feed_items to authenticated;

create policy hub_runs_select_own on public.hub_agent_runs for select to authenticated
  using (owner_id = (select auth.uid()));
grant select on public.hub_agent_runs to authenticated;

create policy hub_activity_select_own on public.hub_activity_log for select to authenticated
  using (owner_id = (select auth.uid()));
grant select on public.hub_activity_log to authenticated;

revoke execute on function public.hub_current_actor(), public.hub_before_write(), public.hub_block_delete(),
  public.hub_log_change(), public.hub_activity_append_only() from public, anon, authenticated;
-- Los triggers se ejecutan con el rol de la sesión: el usuario de la app necesita resolver el autor.
grant execute on function public.hub_current_actor() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Funciones de agentes (hub_agent.*). SECURITY DEFINER: escriben aunque hub_agent no tenga
-- privilegios sobre tablas. Validan todo; cualquier error aborta sin escribir nada.
-- ---------------------------------------------------------------------------------------------

create or replace function hub_agent.owner() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v uuid; n int;
begin
  select count(*), min(id::text)::uuid into n, v from auth.users;
  if n <> 1 then raise exception 'hub_agent: se esperaba un único usuario propietario (hay %)', n; end if;
  return v;
end $$;

create or replace function hub_agent.begin_call(p_actor text, p_ref text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := hub_agent.owner(); n int;
begin
  if p_actor is null or p_actor not in ('claude', 'chatgpt', 'automation') then
    raise exception 'hub_agent: actor debe ser claude, chatgpt o automation';
  end if;
  -- Freno ante bucles: máximo 300 escrituras de un mismo actor por hora.
  select count(*) into n from public.hub_activity_log
   where owner_id = v_owner and actor = p_actor and occurred_at > now() - interval '1 hour';
  if n >= 300 then raise exception 'hub_agent: límite de 300 escrituras por hora alcanzado para %', p_actor; end if;
  perform set_config('hub.actor', p_actor, true);
  perform set_config('hub.request_ref', coalesce(left(p_ref, 200), ''), true);
  return v_owner;
end $$;

create or replace function hub_agent.txt(p jsonb, k text, max_len int) returns text
language plpgsql immutable set search_path = '' as $$
declare v text := nullif(btrim(p ->> k), '');
begin
  if v is not null and char_length(v) > max_len then
    raise exception 'hub_agent: % supera % caracteres', k, max_len;
  end if;
  return v;
end $$;

create or replace function hub_agent.task_json(t public.hub_tasks) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'title', t.title, 'details', t.details, 'assignee', t.assignee,
    'status', t.status, 'priority', t.priority, 'due_date', t.due_date, 'project', t.project,
    'source', t.source, 'dedupe_key', t.dedupe_key, 'owner_edited', t.owner_edited, 'version', t.version,
    'archived', t.archived_at is not null, 'created_by', t.created_by, 'updated_by', t.updated_by,
    'updated_at', t.updated_at);
$$;

-- Crea o actualiza una tarea por dedupe_key. Repetir la misma llamada no duplica nada.
-- Si Renzo ya editó la tarea (owner_edited), no se pisan título/detalles/prioridad/fecha/dueño.
create or replace function hub_agent.task_upsert(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor text := p ->> 'actor';
  v_key text := hub_agent.txt(p, 'dedupe_key', 200);
  v_owner uuid;
  v_title text := hub_agent.txt(p, 'title', 300);
  v_details text := hub_agent.txt(p, 'details', 5000);
  v_assignee text := coalesce(hub_agent.txt(p, 'assignee', 20), 'renzo');
  v_status text := coalesce(hub_agent.txt(p, 'status', 20), 'todo');
  v_priority smallint := coalesce((p ->> 'priority')::smallint, 3);
  v_due date := nullif(p ->> 'due_date', '')::date;
  v_project text := hub_agent.txt(p, 'project', 80);
  v_ref text := hub_agent.txt(p, 'source_ref', 300);
  t public.hub_tasks;
begin
  if jsonb_typeof(p) <> 'object' then raise exception 'hub_agent: el payload debe ser un objeto JSON'; end if;
  if v_key is null then raise exception 'hub_agent: dedupe_key es obligatorio (ej. chatgpt:2026-12-05:llamar-agencia)'; end if;
  v_owner := hub_agent.begin_call(v_actor, coalesce(v_ref, v_key));

  select * into t from public.hub_tasks where owner_id = v_owner and dedupe_key = v_key for update;
  if not found then
    if v_title is null then raise exception 'hub_agent: title es obligatorio al crear'; end if;
    insert into public.hub_tasks (owner_id, title, details, assignee, status, priority, due_date, project,
                                  source, source_ref, dedupe_key)
    values (v_owner, v_title, v_details, v_assignee, v_status, v_priority, v_due, v_project,
            case when v_actor in ('claude', 'chatgpt') then v_actor else 'automation' end, v_ref, v_key)
    returning * into t;
    return jsonb_build_object('status', 'created', 'task', hub_agent.task_json(t));
  end if;

  if t.archived_at is not null then
    return jsonb_build_object('status', 'archived_unchanged', 'task', hub_agent.task_json(t));
  end if;
  if t.owner_edited then
    return jsonb_build_object('status', 'kept_owner_edits', 'task', hub_agent.task_json(t));
  end if;
  if (coalesce(v_title, t.title), coalesce(v_details, t.details), case when p ? 'assignee' then v_assignee else t.assignee end,
      case when p ? 'priority' then v_priority else t.priority end, case when p ? 'due_date' then v_due else t.due_date end,
      coalesce(v_project, t.project))
     is not distinct from (t.title, t.details, t.assignee, t.priority, t.due_date, t.project) then
    return jsonb_build_object('status', 'unchanged', 'task', hub_agent.task_json(t));
  end if;
  update public.hub_tasks set
    title = coalesce(v_title, title), details = coalesce(v_details, details),
    assignee = case when p ? 'assignee' then v_assignee else assignee end,
    priority = case when p ? 'priority' then v_priority else priority end,
    due_date = case when p ? 'due_date' then v_due else due_date end,
    project = coalesce(v_project, project)
  where id = t.id returning * into t;
  return jsonb_build_object('status', 'updated', 'task', hub_agent.task_json(t));
end $$;

-- Cambia el estado de una tarea (por id o dedupe_key). expected_version opcional (control de concurrencia).
create or replace function hub_agent.task_set_status(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid;
  v_status text := hub_agent.txt(p, 'status', 20);
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_key text := hub_agent.txt(p, 'dedupe_key', 200);
  v_expected int := nullif(p ->> 'expected_version', '')::int;
  t public.hub_tasks;
begin
  if v_status is null or v_status not in ('todo', 'doing', 'waiting', 'done') then
    raise exception 'hub_agent: status debe ser todo, doing, waiting o done';
  end if;
  v_owner := hub_agent.begin_call(p ->> 'actor', coalesce(hub_agent.txt(p, 'source_ref', 300), v_key, v_id::text));
  select * into t from public.hub_tasks
   where owner_id = v_owner and ((v_id is not null and id = v_id) or (v_id is null and dedupe_key = v_key)) for update;
  if not found then raise exception 'hub_agent: tarea no encontrada'; end if;
  if t.archived_at is not null then raise exception 'hub_agent: la tarea está archivada'; end if;
  if v_expected is not null and v_expected <> t.version then
    return jsonb_build_object('status', 'version_conflict', 'task', hub_agent.task_json(t));
  end if;
  if t.status = v_status then return jsonb_build_object('status', 'unchanged', 'task', hub_agent.task_json(t)); end if;
  update public.hub_tasks set status = v_status where id = t.id returning * into t;
  return jsonb_build_object('status', 'updated', 'task', hub_agent.task_json(t));
end $$;

-- Archiva (o restaura con "restore": true) una tarea o un elemento del feed. Nunca borra.
create or replace function hub_agent.archive(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid;
  v_target text := coalesce(p ->> 'target', 'task');
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_key text := hub_agent.txt(p, 'dedupe_key', 200);
  v_restore boolean := coalesce((p ->> 'restore')::boolean, false);
  v_rid uuid; v_was timestamptz;
begin
  if v_target not in ('task', 'feed') then raise exception 'hub_agent: target debe ser task o feed'; end if;
  v_owner := hub_agent.begin_call(p ->> 'actor', coalesce(hub_agent.txt(p, 'reason', 300), v_key, v_id::text));
  if v_target = 'task' then
    select id, archived_at into v_rid, v_was from public.hub_tasks
     where owner_id = v_owner and ((v_id is not null and id = v_id) or (v_id is null and dedupe_key = v_key)) for update;
  else
    select id, archived_at into v_rid, v_was from public.hub_feed_items
     where owner_id = v_owner and ((v_id is not null and id = v_id) or (v_id is null and dedupe_key = v_key)) for update;
  end if;
  if v_rid is null then raise exception 'hub_agent: registro no encontrado'; end if;
  if (v_restore and v_was is null) or (not v_restore and v_was is not null) then
    return jsonb_build_object('status', 'unchanged', 'id', v_rid);
  end if;
  if v_target = 'task' then
    update public.hub_tasks set archived_at = case when v_restore then null else now() end where id = v_rid;
  else
    update public.hub_feed_items set archived_at = case when v_restore then null else now() end where id = v_rid;
  end if;
  return jsonb_build_object('status', case when v_restore then 'restored' else 'archived' end, 'id', v_rid);
end $$;

-- Publica un lote en el feed. Idempotente por (actor, run_key): repetir devuelve already_published.
-- Cada elemento se deduplica por dedupe_key (por defecto: kind + URL normalizada, o kind + título + fecha).
create or replace function hub_agent.feed_publish(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor text := p ->> 'actor';
  v_run text := hub_agent.txt(p, 'run_key', 200);
  v_owner uuid;
  v_prev jsonb;
  it jsonb;
  v_new int := 0; v_dup int := 0; v_upd int := 0;
  v_kind text; v_title text; v_url text; v_key text; v_date date;
  v_tags text[]; v_rel smallint;
  r public.hub_feed_items;
  v_result jsonb;
  v_run_id uuid;
begin
  if v_run is null then raise exception 'hub_agent: run_key es obligatorio (ej. news-2026-12-05)'; end if;
  if jsonb_typeof(p -> 'items') <> 'array' then raise exception 'hub_agent: items debe ser un array'; end if;
  if jsonb_array_length(p -> 'items') = 0 or jsonb_array_length(p -> 'items') > 50 then
    raise exception 'hub_agent: items debe tener entre 1 y 50 elementos';
  end if;
  v_owner := hub_agent.begin_call(v_actor, v_run);

  select result into v_prev from public.hub_agent_runs
   where owner_id = v_owner and actor = v_actor and operation = 'feed_publish' and run_key = v_run;
  if found then return v_prev || jsonb_build_object('status', 'already_published'); end if;

  for it in select value from jsonb_array_elements(p -> 'items') loop
    if jsonb_typeof(it) <> 'object' then raise exception 'hub_agent: cada item debe ser un objeto'; end if;
    v_kind := coalesce(hub_agent.txt(it, 'kind', 20), 'news');
    v_title := hub_agent.txt(it, 'title', 300);
    if v_title is null then raise exception 'hub_agent: item sin title'; end if;
    v_url := hub_agent.txt(it, 'url', 2000);
    if v_url is not null and v_url !~* '^https?://' then v_url := null; end if;
    v_date := coalesce(nullif(it ->> 'feed_date', '')::date, (now() at time zone 'Europe/Amsterdam')::date);
    v_key := coalesce(hub_agent.txt(it, 'dedupe_key', 200),
      case when v_url is not null
        then v_kind || ':url:' || md5(lower(regexp_replace(regexp_replace(v_url, '#.*$', ''), '/+$', '')))
        else v_kind || ':txt:' || md5(lower(v_title) || '|' || v_date::text) end);
    select coalesce(array_agg(left(btrim(x), 40)), '{}') into v_tags
      from (select jsonb_array_elements_text(coalesce(it -> 'tags', '[]'::jsonb)) x limit 12) s where btrim(x) <> '';
    v_rel := nullif(it ->> 'relevance', '')::smallint;

    select * into r from public.hub_feed_items where owner_id = v_owner and dedupe_key = v_key for update;
    if not found then
      insert into public.hub_feed_items (owner_id, kind, title, summary, body_md, url, source_name, topic, tags,
                                         relevance, published_at, feed_date, dedupe_key, run_key)
      values (v_owner, v_kind, v_title, hub_agent.txt(it, 'summary', 2000), hub_agent.txt(it, 'body_md', 20000), v_url,
              hub_agent.txt(it, 'source_name', 120), hub_agent.txt(it, 'topic', 80), v_tags, v_rel,
              nullif(it ->> 'published_at', '')::timestamptz, v_date, v_key, v_run);
      v_new := v_new + 1;
    elsif r.archived_at is null and r.read_at is null
          and (r.summary, r.relevance) is distinct from (coalesce(hub_agent.txt(it, 'summary', 2000), r.summary), coalesce(v_rel, r.relevance)) then
      update public.hub_feed_items set summary = coalesce(hub_agent.txt(it, 'summary', 2000), summary),
             relevance = coalesce(v_rel, relevance) where id = r.id;
      v_upd := v_upd + 1;
    else
      v_dup := v_dup + 1;
    end if;
  end loop;

  v_result := jsonb_build_object('status', 'published', 'run_key', v_run, 'new', v_new, 'updated', v_upd, 'duplicates', v_dup);
  insert into public.hub_agent_runs (owner_id, actor, operation, run_key, result)
  values (v_owner, v_actor, 'feed_publish', v_run, v_result) returning id into v_run_id;
  insert into public.hub_activity_log (owner_id, actor, operation, table_name, record_id, changes, request_ref)
  values (v_owner, v_actor, 'publish_run', 'hub_agent_runs', v_run_id, v_result, v_run);
  return v_result;
end $$;

-- Lectura para agentes (no tienen SELECT sobre tablas): tareas abiertas y recientes.
create or replace function hub_agent.tasks_list(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_owner uuid := hub_agent.owner();
  v_assignee text := nullif(p ->> 'assignee', '');
  v_done boolean := coalesce((p ->> 'include_done')::boolean, false);
  v_limit int := least(greatest(coalesce((p ->> 'limit')::int, 50), 1), 200);
begin
  return coalesce((select jsonb_agg(hub_agent.task_json(t) order by t.priority, t.due_date nulls last, t.updated_at desc)
    from (select * from public.hub_tasks t
           where t.owner_id = v_owner and t.archived_at is null
             and (v_assignee is null or t.assignee = v_assignee)
             and (v_done or t.status <> 'done')
           order by t.priority, t.due_date nulls last, t.updated_at desc limit v_limit) t), '[]'::jsonb);
end $$;

create or replace function hub_agent.contract() returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('contract', 'rise-desk-agent', 'version', 1,
    'functions', jsonb_build_array('task_upsert', 'task_set_status', 'archive', 'feed_publish', 'tasks_list', 'contract'),
    'doc', 'github.com/rellmen/renzo-hub/blob/staging/docs/AGENT-PROTOCOL.md');
$$;

revoke all on all functions in schema hub_agent from public, anon, authenticated;
grant execute on function hub_agent.task_upsert(jsonb), hub_agent.task_set_status(jsonb), hub_agent.archive(jsonb),
  hub_agent.feed_publish(jsonb), hub_agent.tasks_list(jsonb), hub_agent.contract() to hub_agent;

comment on table public.hub_tasks is 'Rise Desk: tareas de Renzo, Claude y ChatGPT. Agentes solo vía hub_agent.*. Sin borrado físico.';
comment on table public.hub_feed_items is 'Rise Desk: feed de noticias, empleo, ZZP e informes cortos. Agentes solo vía hub_agent.feed_publish.';
comment on table public.hub_activity_log is 'Rise Desk: registro append-only de cambios (autor, fecha, operación, registro).';
comment on table public.hub_agent_runs is 'Rise Desk: idempotencia por (actor, operación, run_key).';

commit;
