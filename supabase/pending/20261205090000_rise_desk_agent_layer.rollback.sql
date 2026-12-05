-- Rollback de 20261205090000_rise_desk_agent_layer.sql
-- Retira SOLO los objetos de Rise Desk. Borra las tareas, el feed y el registro de actividad de Rise Desk
-- (haz antes una exportación si quieres conservarlos). No toca ninguna tabla anterior.
begin;
drop schema if exists hub_agent cascade;
drop table if exists public.hub_activity_log;
drop table if exists public.hub_agent_runs;
drop table if exists public.hub_feed_items;
drop table if exists public.hub_tasks;
drop function if exists public.hub_log_change();
drop function if exists public.hub_before_write();
drop function if exists public.hub_block_delete();
drop function if exists public.hub_activity_append_only();
drop function if exists public.hub_current_actor();
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'hub_agent') then
    execute 'revoke hub_agent from postgres';
    execute 'drop role hub_agent';
  end if;
end $$;
commit;
