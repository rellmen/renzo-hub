-- Pruebas de Rise Desk. Cada bloque falla con una excepción si algo no se cumple.
\set ON_ERROR_STOP on
\set QUIET on
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as
$$ begin if not coalesce(cond,false) then raise exception 'FALLO: %', msg; end if; raise notice 'OK  %', msg; end $$;
create or replace function pg_temp.fails(sql text, msg text) returns void language plpgsql as
$$ begin begin execute sql; exception when others then raise notice 'OK  % (%)', msg, left(sqlerrm, 70); return; end; raise exception 'FALLO: % (no dio error)', msg; end $$;

-- 1. Agente crea tarea; repetir no duplica (idempotencia)
begin; set local role hub_agent;
select pg_temp.ok((hub_agent.task_upsert('{"actor":"chatgpt","dedupe_key":"chatgpt:t1","title":"Llamar a la agencia","assignee":"renzo","priority":2}')->>'status')='created','agente crea tarea');
select pg_temp.ok((hub_agent.task_upsert('{"actor":"chatgpt","dedupe_key":"chatgpt:t1","title":"Llamar a la agencia","assignee":"renzo","priority":2}')->>'status')='unchanged','repetir = unchanged');
select pg_temp.ok((hub_agent.task_upsert('{"actor":"chatgpt","dedupe_key":"chatgpt:t1","priority":1}')->>'status')='updated','agente actualiza prioridad');
select pg_temp.ok((hub_agent.task_upsert('{"actor":"claude","dedupe_key":"claude:t2","title":"Preparar migración","assignee":"claude"}')->>'status')='created','claude crea su tarea');
commit;
select pg_temp.ok((select count(*) from hub_tasks)=2,'sin duplicados: 2 tareas');
select pg_temp.ok((select source||'/'||created_by from hub_tasks where dedupe_key='chatgpt:t1')='chatgpt/chatgpt','autor y origen chatgpt');

-- 2. El rol de agente no puede leer ni escribir tablas directamente
begin; set local role hub_agent;
select pg_temp.fails('select * from public.hub_tasks','agente sin SELECT directo');
select pg_temp.fails('insert into public.hub_tasks(owner_id,title) values (hub_agent.owner(),''x'')','agente sin INSERT directo');
select pg_temp.fails('select * from public.hub_records','agente sin acceso a otras tablas');
select pg_temp.fails('select hub_agent.owner()','agente no llama funciones internas');
rollback;

-- 3. Actor inválido y payload incompleto se rechazan sin escribir
begin; set local role hub_agent;
select pg_temp.fails($q$select hub_agent.task_upsert('{"actor":"renzo","dedupe_key":"x","title":"y"}')$q$,'actor renzo no permitido a agentes');
select pg_temp.fails($q$select hub_agent.task_upsert('{"actor":"chatgpt","title":"sin clave"}')$q$,'dedupe_key obligatorio');
rollback;

-- 4. Renzo (authenticated) edita; el agente ya no pisa sus cambios
begin; set local role authenticated; set local request.jwt.claims = '{"sub":"9869acf8-1946-430d-a74d-41e1ee40cfde"}';
update hub_tasks set title='Llamar a SD Worx' where dedupe_key='chatgpt:t1';
commit;
begin; set local role hub_agent;
select pg_temp.ok((hub_agent.task_upsert('{"actor":"chatgpt","dedupe_key":"chatgpt:t1","title":"Otro título"}')->>'status')='kept_owner_edits','respeta edición de Renzo');
select pg_temp.ok((hub_agent.task_set_status('{"actor":"chatgpt","dedupe_key":"chatgpt:t1","status":"done"}')->>'status')='updated','agente marca hecha');
select pg_temp.ok((hub_agent.task_set_status('{"actor":"chatgpt","dedupe_key":"chatgpt:t1","status":"done"}')->>'status')='unchanged','estado repetido = unchanged');
select pg_temp.ok((hub_agent.task_set_status('{"actor":"chatgpt","dedupe_key":"chatgpt:t1","status":"todo","expected_version":1}')->>'status')='version_conflict','control de versión');
commit;
select pg_temp.ok((select title from hub_tasks where dedupe_key='chatgpt:t1')='Llamar a SD Worx','título de Renzo intacto');
select pg_temp.ok((select completed_at is not null from hub_tasks where dedupe_key='chatgpt:t1'),'completed_at rellenado');

-- 5. Archivado lógico y sin borrado físico
begin; set local role hub_agent;
select pg_temp.ok((hub_agent.archive('{"actor":"claude","target":"task","dedupe_key":"claude:t2"}')->>'status')='archived','archivar');
select pg_temp.ok((hub_agent.archive('{"actor":"claude","target":"task","dedupe_key":"claude:t2"}')->>'status')='unchanged','archivar dos veces = unchanged');
commit;
begin; set local role authenticated; set local request.jwt.claims = '{"sub":"9869acf8-1946-430d-a74d-41e1ee40cfde"}';
select pg_temp.fails('delete from hub_tasks','authenticated no puede borrar');
select pg_temp.fails($q$update hub_tasks set created_by='chatgpt'$q$,'no puede falsear autor');
select pg_temp.fails('update hub_activity_log set actor=''x''','log inmutable para la app');
rollback;
select pg_temp.fails('delete from hub_tasks','ni siquiera postgres borra sin purga explícita');
select pg_temp.ok((select count(*) from hub_tasks where archived_at is not null)=1,'tarea archivada sigue existiendo');

-- 6. Renzo crea una tarea: autor renzo aunque intente decir otra cosa
begin; set local role authenticated; set local request.jwt.claims = '{"sub":"9869acf8-1946-430d-a74d-41e1ee40cfde"}';
insert into hub_tasks(owner_id,title,assignee,created_by,source) values ('9869acf8-1946-430d-a74d-41e1ee40cfde','Revisar CV','renzo','chatgpt','chatgpt');
select pg_temp.ok((select created_by||'/'||source from hub_tasks where title='Revisar CV')='renzo/manual','autor forzado a renzo');
select pg_temp.fails($q$insert into hub_tasks(owner_id,title) values (gen_random_uuid(),'ajena')$q$,'RLS: no inserta para otro dueño');
commit;
begin; set local role anon;
select pg_temp.fails('select * from hub_tasks','anon sin acceso');
rollback;

-- 7. Feed: idempotencia por run_key y deduplicación por URL
begin; set local role hub_agent;
select pg_temp.ok((hub_agent.feed_publish('{"actor":"chatgpt","run_key":"news-2026-12-05","items":[
 {"kind":"news","title":"ASML amplía Veldhoven","url":"https://example.org/a/","summary":"s","relevance":80,"tags":["asml","nl"]},
 {"kind":"job","title":"Inventory analyst","url":"https://example.org/j#frag"},
 {"kind":"news","title":"Sin enlace"}]}')->>'new')::int=3,'publica 3');
select pg_temp.ok((hub_agent.feed_publish('{"actor":"chatgpt","run_key":"news-2026-12-05","items":[{"kind":"news","title":"otro"}]}')->>'status')='already_published','mismo run_key = already_published');
select pg_temp.ok((hub_agent.feed_publish('{"actor":"chatgpt","run_key":"news-2026-12-05b","items":[{"kind":"news","title":"ASML amplía Veldhoven","url":"https://example.org/a"}]}')->>'duplicates')::int=1,'misma URL normalizada = duplicado');
select pg_temp.fails($q$select hub_agent.feed_publish('{"actor":"chatgpt","items":[{"title":"x"}]}')$q$,'run_key obligatorio');
select pg_temp.fails($q$select hub_agent.feed_publish('{"actor":"chatgpt","run_key":"bad","items":[{"title":"x","url":"javascript:alert(1)","kind":"virus"}]}')$q$,'kind inválido rechazado');
commit;
select pg_temp.ok((select count(*) from hub_feed_items)=3,'feed sin duplicados');
select pg_temp.ok((select count(*) from hub_agent_runs)=2,'2 ejecuciones registradas');

-- 8. Renzo marca leído/guardado; no puede editar el contenido del agente
begin; set local role authenticated; set local request.jwt.claims = '{"sub":"9869acf8-1946-430d-a74d-41e1ee40cfde"}';
update hub_feed_items set read_at=now(), saved_at=now() where kind='job';
select pg_temp.fails($q$update hub_feed_items set title='x'$q$,'no edita contenido del feed');
commit;

-- 9. Registro de actividad: autor, operación y registro afectado
select pg_temp.ok((select count(*) from hub_activity_log where actor='chatgpt' and operation='insert' and table_name='hub_tasks')=1,'log: insert chatgpt');
select pg_temp.ok((select count(*) from hub_activity_log where actor='renzo' and operation='update' and table_name='hub_tasks')=1,'log: edición de renzo');
select pg_temp.ok((select count(*) from hub_activity_log where actor='chatgpt' and operation='status')=1,'log: cambio de estado');
select pg_temp.ok((select count(*) from hub_activity_log where actor='claude' and operation='archive')=1,'log: archivado');
select pg_temp.ok((select count(*) from hub_activity_log where operation='publish_run')=2,'log: publicaciones');
select pg_temp.ok((select changes->'title'->>1 from hub_activity_log where actor='renzo' and table_name='hub_tasks' and operation='update')='Llamar a SD Worx','log guarda antes/después');
select pg_temp.ok((select count(*) from hub_activity_log where request_ref='news-2026-12-05')>=1,'log guarda run_key');

-- 10. Lectura para agentes
begin; set local role hub_agent;
select pg_temp.ok(jsonb_array_length(hub_agent.tasks_list('{"include_done":true}'))=2,'tasks_list (sin archivadas)');
select pg_temp.ok(jsonb_array_length(hub_agent.tasks_list('{"assignee":"renzo"}'))=1,'tasks_list filtra hechas y dueño');
select pg_temp.ok((hub_agent.contract()->>'version')='1','contract');
commit;
\echo 'TODAS LAS PRUEBAS DE RISE DESK PASAN'
