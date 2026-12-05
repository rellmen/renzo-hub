# Rise Desk

App personal de Renzo donde él, **Claude** y **ChatGPT** comparten tareas y un feed. Independiente de Rise (no forma parte de Nodalys).
Decisión de Renzo (05-12-2026): opción A, app nueva como extensión de Rise, misma Supabase; las noticias las publica ChatGPT.

| Pestaña | Qué responde |
| --- | --- |
| Hoy | Lo siguiente para ti, lo que llevan las IA, lo nuevo del feed y los últimos movimientos |
| Tareas | Mías · Claude · ChatGPT · Hechas · Archivadas. Crear, editar, cambiar dueño/estado, archivar y restaurar |
| Feed | Noticias, empleo y ZZP por día y relevancia. Guardar, marcar leído, archivar |
| Actividad | Registro de solo lectura: quién cambió qué y cuándo, filtrable por autor |
| Ajustes | Sesión y cómo escriben los agentes |

## Refresco

- Botón **Actualizar** (cabecera en móvil, barra lateral en ordenador) con la hora de la última carga.
- **En vivo:** suscripción Supabase Realtime a `hub_tasks`, `hub_feed_items` y `hub_activity_log` (filtrada por dueño, con RLS). Necesita esas tablas en la publicación `supabase_realtime`.
- **Auto 15 s:** si el tiempo real no conecta, la app pide datos nuevos cada 15 s mientras está visible y al volver a la pestaña.

## Datos

- Tablas `hub_tasks`, `hub_feed_items`, `hub_agent_runs`, `hub_activity_log` (Supabase producción `mgncykyrhavpepfggmng`, aplicada 05-12-2026).
  Migración y rollback en `supabase/pending/20261205090000_rise_desk_agent_layer*.sql` (no reaplicar). **Staging no la tiene** (proyecto pausado):
  las previews muestran el aviso «Rise Desk aún no está instalado».
- La app escribe como Renzo con RLS: tareas con control de versión (`version`), feed solo `read_at`/`saved_at`/`archived_at`. Nadie puede borrar.
- Los agentes escriben con `hub_agent.*`: ver `docs/AGENT-PROTOCOL.md`.

## Código

Vite + React 19 + Tailwind 4. Reutiliza acceso y diseño Nocturne de `apps/rise-react/src` (alias `@/`) sin copiarlos; esta app es `~/`.
Lógica pura en `src/lib/desk.ts` (tests en `desk.test.ts`).

## Entornos

- Proyecto Vercel `rise-desk` (`prj_zsAyPQ61cMW5GSbV29tu7jqtDCq9`, raíz `apps/rise-desk`), creado el 05-12-2026. Dominio de producción `rise-desk-pi.vercel.app` (`rise-desk.vercel.app` pertenece a otra cuenta). Previews `rise-desk-*.vercel.app` → staging
  (`nocturne-environment.mjs`). Variables: `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY` del entorno.

## Comandos

```sh
npm install --legacy-peer-deps
npm test && npm run build
../../tests/db/rise-desk/run.sh                                   # migración + permisos en Postgres local
npx vite preview --port 4190 & DESK_QA_BASE_URL=http://127.0.0.1:4190 node ../../tests/e2e/rise-desk-visual-mock.mjs
```
