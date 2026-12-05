\set ON_ERROR_STOP on
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin if not coalesce(c,false) then raise exception 'FALLO: %', m; end if; raise notice 'OK  %', m; end $$;
create or replace function pg_temp.fails(sql text, m text) returns void language plpgsql as $$ begin begin execute sql; exception when others then raise notice 'OK  % (%)', m, left(sqlerrm,70); return; end; raise exception 'FALLO: % (no dio error)', m; end $$;
create temp table snap as select id, md5(row(r.*)::text) h from public.hub_records r;
grant select on snap to finance_agent;

begin; set local role finance_agent;
select pg_temp.ok((finance_agent.publish('{"actor":"chatgpt","run_key":"cfo-2026-w49","reviews":[{"week":"2026-W49","period_start":"2026-11-30","period_end":"2026-12-06","summary":"Gasto alto en supermercado","body_md":"## Semana\n- ok","metrics":{"spent":312.5}}],"estimates":[{"kind":"forecast","stream":"zzp","period_month":"2026-12","net_amount":800,"low":500,"high":1100},{"kind":"estimate","stream":"salary","period_month":"2026-12","net_amount":2450.555}]}')->>'new')::int=3,'publica 1 revisión y 2 estimaciones');
select pg_temp.ok((finance_agent.publish('{"actor":"chatgpt","run_key":"cfo-2026-w49","reviews":[{"week":"2026-W50"}]}')->>'status')='already_published','mismo run_key = already_published');
select pg_temp.ok((finance_agent.publish('{"actor":"chatgpt","run_key":"cfo-2026-w49b","estimates":[{"kind":"estimate","stream":"salary","period_month":"2026-12","net_amount":2450.555}]}')->>'unchanged')::int=1,'misma estimación = unchanged');
select pg_temp.ok((finance_agent.publish('{"actor":"chatgpt","run_key":"cfo-2026-w49c","estimates":[{"kind":"estimate","stream":"salary","period_month":"2026-12","net_amount":2500}]}')->>'updated')::int=1,'estimación pendiente se refresca');
select pg_temp.fails($q$select finance_agent.publish('{"actor":"chatgpt","run_key":"x","estimates":[{"kind":"actual","stream":"salary","period_month":"2026-12","net_amount":1}]}')$q$,'nunca actual (dato real)');
select pg_temp.fails($q$select finance_agent.publish('{"actor":"chatgpt","run_key":"x","estimates":[{"kind":"estimate","stream":"salary","period_month":"2026-12","net_amount":-5}]}')$q$,'importe negativo rechazado');
select pg_temp.fails($q$select finance_agent.publish('{"actor":"chatgpt","run_key":"x","estimates":[{"kind":"estimate","stream":"salary","period_month":"2026-12","net_amount":"1000"}]}')$q$,'importe como texto rechazado');
select pg_temp.fails($q$select finance_agent.publish('{"actor":"renzo","run_key":"x","reviews":[{"week":"2026-W49"}]}')$q$,'actor renzo no permitido');
select pg_temp.fails('select * from public.hub_records','sin SELECT directo');
select pg_temp.fails($q$update public.hub_records set title='x'$q$,'sin UPDATE directo');
select pg_temp.fails('select finance_agent.put(finance_agent.owner(),''finance_review'',''k'',''t'',now(),''{}'')','sin acceso a funciones internas');
commit;
-- Renzo revisa una estimación: el agente ya no la toca
update public.hub_records set requires_review=false, status='confirmed' where record_type='finance_estimate' and payload->>'stream'='salary';
begin; set local role finance_agent;
select pg_temp.ok((finance_agent.publish('{"actor":"chatgpt","run_key":"cfo-2026-w50","estimates":[{"kind":"estimate","stream":"salary","period_month":"2026-12","net_amount":9999}]}')->>'kept_reviewed')::int=1,'respeta lo revisado por Renzo');
select pg_temp.ok(jsonb_array_length(finance_agent.list('{}'))=3,'list solo devuelve sus registros');
select pg_temp.ok((finance_agent.contract()->>'version')='1','contract');
commit;
select pg_temp.ok((select (payload->>'net_amount')::numeric from public.hub_records where record_type='finance_estimate' and payload->>'stream'='salary')=2500,'valor confirmado intacto');
select pg_temp.ok((select (payload->>'net_amount')::numeric from public.hub_records where record_type='finance_estimate' and payload->>'stream'='salary')=2500 and
  (select count(*) from public.hub_records where record_type='finance_estimate')=2,'sin duplicados');
select pg_temp.ok((select count(*) from snap s join public.hub_records r using(id) where md5(row(r.*)::text)=s.h)=2,'bank_tx y factura ZZP intactos');
select pg_temp.ok((select bool_and(requires_review and source='automation') from public.hub_records where record_type='finance_review'),'revisión pendiente de revisión y marcada como automation');
select pg_temp.ok((select count(*) from public.hub_records where record_type='finance_agent_run')=4,'4 tandas registradas');
select pg_temp.ok((select payload ? 'gross_amount' from public.hub_records where payload->>'stream'='zzp')=false,'desconocido se omite, no 0');
begin; set local role anon; select pg_temp.fails('select finance_agent.contract()','anon sin acceso'); rollback;
begin; set local role authenticated; select pg_temp.fails('select finance_agent.contract()','authenticated sin acceso'); rollback;
\echo 'TODAS LAS PRUEBAS DE FINANCE AGENT PASAN'
