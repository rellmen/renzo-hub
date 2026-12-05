-- My Finance (Rise Finance) · publicación de ChatGPT/Claude: revisiones semanales, estimaciones y previsiones.
-- Proyecto: Renzo Hub (mgncykyrhavpepfggmng). Solo aditiva: crea el esquema y rol finance_agent y funciones.
-- No crea tablas ni toca filas existentes: escribe SOLO en public.hub_records con domain 'money' y
-- record_type 'finance_review', 'finance_estimate' o 'finance_agent_run' (tipos nuevos, sin uso previo).
-- Nunca lee ni escribe bank_tx, nóminas (payroll_*), turnos, ZZP ni ningún otro registro.
-- Contrato: docs/FINANCE-AGENT-CONTRACT.md
--
-- Uso:  begin; set local role finance_agent; select finance_agent.publish('{...}'::jsonb); commit;

begin;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'finance_agent') then
    create role finance_agent nologin noinherit;
  end if;
end $$;
do $$ begin
  execute 'grant finance_agent to postgres with set true, inherit false';
exception when others then
  execute 'grant finance_agent to postgres';
end $$;

create schema if not exists finance_agent;
revoke all on schema finance_agent from public;
grant usage on schema finance_agent to finance_agent;

-- Único dueño del proyecto (app personal).
create or replace function finance_agent.owner() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v uuid; n int;
begin
  select count(*), min(id::text)::uuid into n, v from auth.users;
  if n <> 1 then raise exception 'finance_agent: se esperaba un único usuario (hay %)', n; end if;
  return v;
end $$;

-- Texto limpio con longitud máxima (error si se excede).
create or replace function finance_agent.txt(p jsonb, k text, max_len int) returns text
language plpgsql immutable set search_path = '' as $$
declare v text := nullif(btrim(p ->> k), '');
begin
  if v is not null and char_length(v) > max_len then raise exception 'finance_agent: % supera % caracteres', k, max_len; end if;
  return v;
end $$;

-- Importe: número JSON >= 0 o null. Desconocido = omitir (nunca 0 por defecto).
create or replace function finance_agent.amount(p jsonb, k text) returns numeric
language plpgsql immutable set search_path = '' as $$
begin
  if p -> k is null or p -> k = 'null'::jsonb then return null; end if;
  if jsonb_typeof(p -> k) <> 'number' then raise exception 'finance_agent: % debe ser un número', k; end if;
  if (p ->> k)::numeric < 0 or (p ->> k)::numeric > 10000000 then raise exception 'finance_agent: % fuera de rango', k; end if;
  return round((p ->> k)::numeric, 2);
end $$;

-- Una fila ya revisada por Renzo no la vuelve a tocar ningún agente.
create or replace function finance_agent.reviewed(r public.hub_records) returns boolean
language sql immutable set search_path = '' as $$
  select r.requires_review = false
      or coalesce(r.status, '') in ('confirmed', 'accepted', 'rejected', 'dismissed')
      or nullif(r.payload ->> 'reviewed_at', '') is not null
$$;

-- Inserta o refresca un registro del agente por (record_type, dedupe_key). Devuelve created|updated|unchanged|kept_reviewed.
create or replace function finance_agent.put(p_owner uuid, p_type text, p_key text, p_title text, p_when timestamptz, p_payload jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare r public.hub_records;
begin
  if p_type not in ('finance_review', 'finance_estimate') then raise exception 'finance_agent: tipo no permitido'; end if;
  select * into r from public.hub_records
   where owner_id = p_owner and domain = 'money' and record_type = p_type and source = 'automation'
     and payload ->> 'dedupe_key' = p_key
   order by created_at limit 1 for update;
  if not found then
    insert into public.hub_records (owner_id, domain, record_type, title, status, occurred_at, payload, source, requires_review)
    values (p_owner, 'money', p_type, p_title, 'pending_review', p_when, p_payload, 'automation', true);
    return 'created';
  end if;
  if finance_agent.reviewed(r) then return 'kept_reviewed'; end if;
  if r.title is not distinct from p_title and (r.payload - 'run_key' - 'published_at') = (p_payload - 'run_key' - 'published_at') then
    return 'unchanged';
  end if;
  update public.hub_records set title = p_title, occurred_at = p_when, payload = p_payload where id = r.id;
  return 'updated';
end $$;

-- Publica una tanda. Idempotente por (actor, run_key): repetir devuelve already_published sin escribir.
create or replace function finance_agent.publish(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid := finance_agent.owner();
  v_actor text := p ->> 'actor';
  v_run text := finance_agent.txt(p, 'run_key', 200);
  v_prev jsonb;
  it jsonb;
  v_key text; v_title text; v_when timestamptz; v_status text; v_payload jsonb; v_kind text; v_stream text; v_month text; v_week text;
  n_new int := 0; n_upd int := 0; n_same int := 0; n_kept int := 0; n int;
  v_result jsonb;
begin
  if jsonb_typeof(p) <> 'object' then raise exception 'finance_agent: el payload debe ser un objeto JSON'; end if;
  if v_actor is null or v_actor not in ('chatgpt', 'claude', 'automation') then raise exception 'finance_agent: actor debe ser chatgpt, claude o automation'; end if;
  if v_run is null then raise exception 'finance_agent: run_key es obligatorio (ej. cfo-2026-w49)'; end if;
  if coalesce(jsonb_array_length(p -> 'reviews'), 0) + coalesce(jsonb_array_length(p -> 'estimates'), 0) = 0 then
    raise exception 'finance_agent: envía al menos una revisión o una estimación';
  end if;
  if coalesce(jsonb_array_length(p -> 'reviews'), 0) > 10 or coalesce(jsonb_array_length(p -> 'estimates'), 0) > 60 then
    raise exception 'finance_agent: máximo 10 revisiones y 60 estimaciones por tanda';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('finance_agent:' || v_owner::text, 0));
  select payload -> 'result' into v_prev from public.hub_records
   where owner_id = v_owner and domain = 'money' and record_type = 'finance_agent_run'
     and payload ->> 'actor' = v_actor and payload ->> 'run_key' = v_run limit 1;
  if v_prev is not null then return v_prev || jsonb_build_object('status', 'already_published'); end if;

  select count(*) into n from public.hub_records
   where owner_id = v_owner and record_type = 'finance_agent_run' and created_at > now() - interval '1 hour';
  if n >= 20 then raise exception 'finance_agent: límite de 20 tandas por hora'; end if;

  -- Revisiones semanales --------------------------------------------------------------------
  for it in select value from jsonb_array_elements(coalesce(p -> 'reviews', '[]'::jsonb)) loop
    v_week := finance_agent.txt(it, 'week', 10);
    if v_week is null or v_week !~ '^\d{4}-W\d{2}$' then raise exception 'finance_agent: review.week debe ser AAAA-Www (ej. 2026-W49)'; end if;
    v_title := coalesce(finance_agent.txt(it, 'title', 300), 'Revisión financiera ' || v_week);
    v_key := coalesce(finance_agent.txt(it, 'dedupe_key', 200), 'review:' || v_week);
    v_when := coalesce(nullif(it ->> 'period_end', '')::date, current_date)::timestamptz;
    v_payload := jsonb_strip_nulls(jsonb_build_object(
      'dedupe_key', v_key, 'actor', v_actor, 'run_key', v_run, 'published_at', now(), 'kind', 'weekly_review',
      'week', v_week, 'period_start', nullif(it ->> 'period_start', '')::date, 'period_end', nullif(it ->> 'period_end', '')::date,
      'summary', finance_agent.txt(it, 'summary', 2000), 'body_md', finance_agent.txt(it, 'body_md', 50000),
      'highlights', case when jsonb_typeof(it -> 'highlights') = 'array' then it -> 'highlights' end,
      'metrics', case when jsonb_typeof(it -> 'metrics') = 'object' then it -> 'metrics' end,
      'disclaimer', 'Estimación de IA pendiente de revisión: no es un dato real ni confirmado.'));
    v_status := finance_agent.put(v_owner, 'finance_review', v_key, v_title, v_when, v_payload);
    if v_status = 'created' then n_new := n_new + 1; elsif v_status = 'updated' then n_upd := n_upd + 1;
    elsif v_status = 'kept_reviewed' then n_kept := n_kept + 1; else n_same := n_same + 1; end if;
  end loop;

  -- Estimaciones y previsiones ------------------------------------------------------------------
  for it in select value from jsonb_array_elements(coalesce(p -> 'estimates', '[]'::jsonb)) loop
    v_kind := coalesce(finance_agent.txt(it, 'kind', 20), 'estimate');
    if v_kind not in ('estimate', 'forecast') then raise exception 'finance_agent: estimate.kind debe ser estimate o forecast (nunca actual)'; end if;
    v_stream := finance_agent.txt(it, 'stream', 20);
    if v_stream is null or v_stream not in ('salary', 'zzp', 'freelance', 'other', 'expenses', 'savings', 'net_worth') then
      raise exception 'finance_agent: estimate.stream no válido';
    end if;
    v_month := finance_agent.txt(it, 'period_month', 7);
    if v_month is null or v_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'finance_agent: estimate.period_month debe ser AAAA-MM'; end if;
    v_key := coalesce(finance_agent.txt(it, 'dedupe_key', 200), v_kind || ':' || v_stream || ':' || v_month);
    v_title := coalesce(finance_agent.txt(it, 'description', 300),
      case v_kind when 'forecast' then 'Previsión ' else 'Estimación ' end || v_stream || ' ' || v_month);
    v_payload := jsonb_strip_nulls(jsonb_build_object(
      'dedupe_key', v_key, 'actor', v_actor, 'run_key', v_run, 'published_at', now(), 'kind', v_kind, 'certainty', v_kind,
      'stream', v_stream, 'period_month', v_month, 'currency', coalesce(upper(finance_agent.txt(it, 'currency', 3)), 'EUR'),
      'gross_amount', finance_agent.amount(it, 'gross_amount'), 'net_amount', finance_agent.amount(it, 'net_amount'),
      'amount_excl_vat', finance_agent.amount(it, 'amount_excl_vat'), 'vat_amount', finance_agent.amount(it, 'vat_amount'),
      'low', finance_agent.amount(it, 'low'), 'high', finance_agent.amount(it, 'high'),
      'assumptions', finance_agent.txt(it, 'assumptions', 2000), 'notes', finance_agent.txt(it, 'notes', 2000)));
    v_status := finance_agent.put(v_owner, 'finance_estimate', v_key, v_title, (v_month || '-01')::date::timestamptz, v_payload);
    if v_status = 'created' then n_new := n_new + 1; elsif v_status = 'updated' then n_upd := n_upd + 1;
    elsif v_status = 'kept_reviewed' then n_kept := n_kept + 1; else n_same := n_same + 1; end if;
  end loop;

  v_result := jsonb_build_object('status', 'published', 'run_key', v_run, 'new', n_new, 'updated', n_upd,
                                 'unchanged', n_same, 'kept_reviewed', n_kept);
  insert into public.hub_records (owner_id, domain, record_type, title, status, payload, source, requires_review)
  values (v_owner, 'money', 'finance_agent_run', 'Publicación ' || v_run, 'done',
          jsonb_build_object('actor', v_actor, 'run_key', v_run, 'result', v_result), 'automation', false);
  return v_result;
end $$;

-- Lectura para el agente: SOLO sus propios registros (nunca movimientos, nóminas ni otros datos).
create or replace function finance_agent.list(p jsonb default '{}'::jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'record_type', r.record_type, 'title', r.title, 'status', r.status,
    'reviewed', finance_agent.reviewed(r), 'dedupe_key', r.payload ->> 'dedupe_key', 'run_key', r.payload ->> 'run_key',
    'updated_at', r.updated_at) order by r.updated_at desc), '[]'::jsonb)
  from (select * from public.hub_records r
         where r.owner_id = finance_agent.owner() and r.domain = 'money' and r.source = 'automation'
           and r.record_type in ('finance_review', 'finance_estimate')
           and (p ->> 'record_type' is null or r.record_type = p ->> 'record_type')
         order by r.updated_at desc limit least(greatest(coalesce((p ->> 'limit')::int, 50), 1), 200)) r;
$$;

create or replace function finance_agent.contract() returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('contract', 'finance-agent', 'version', 1, 'project', 'mgncykyrhavpepfggmng',
    'functions', jsonb_build_array('publish', 'list', 'contract'), 'doc', 'github.com/rellmen/renzo-hub/blob/staging/docs/FINANCE-AGENT-CONTRACT.md');
$$;

revoke all on all functions in schema finance_agent from public, anon, authenticated;
grant execute on function finance_agent.publish(jsonb), finance_agent.list(jsonb), finance_agent.contract() to finance_agent;

comment on schema finance_agent is 'My Finance: publicación restringida de revisiones, estimaciones y previsiones de IA (pendientes de revisión).';

commit;
