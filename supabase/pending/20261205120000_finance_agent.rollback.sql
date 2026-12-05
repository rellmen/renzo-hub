-- Rollback de 20261205120000_finance_agent.sql. Retira funciones, esquema y rol.
-- NO borra los registros ya publicados (hub_records finance_review / finance_estimate / finance_agent_run):
-- quedan como registros normales de My Finance; si Renzo quiere quitarlos, se archivan desde la app.
begin;
drop schema if exists finance_agent cascade;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'finance_agent') then
    execute 'revoke finance_agent from postgres';
    execute 'drop role finance_agent';
  end if;
end $$;
commit;
