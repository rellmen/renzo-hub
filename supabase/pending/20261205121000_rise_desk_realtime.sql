-- Rise Desk · tiempo real. Aplicada en producción 05-12-2026 con autorización de Renzo. RLS sigue aplicando a los eventos.
alter publication supabase_realtime add table public.hub_tasks, public.hub_feed_items, public.hub_activity_log;
