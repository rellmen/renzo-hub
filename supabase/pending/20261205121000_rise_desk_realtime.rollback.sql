-- Rollback: la app vuelve al refresco automático cada 15 s.
alter publication supabase_realtime drop table public.hub_tasks, public.hub_feed_items, public.hub_activity_log;
