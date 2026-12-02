# Rise Academy

App personal de estudio de Renzo, independiente de Rise (no forma parte de Nodalys). Prueba de acceso +25 de Cataluña (opción E: Matemáticas + Economía) e idiomas (Neerlandés B2, Inglés C1).

- Pestañas: Hoy · Estudiar · Repasar · Exámenes · Progreso · Ajustes. Modo foco en `/leccion/:id`.
- Reutiliza `apps/rise-react/src` (lector, práctica, simulacros, SelfLearn) sin copiarlo: ver `vite.config.ts`.
- Datos: misma Supabase que Rise. Sesiones de foco en `hub_records` (`learning` / `study_session`). Sin migraciones.
- Vercel: proyecto `rise-academy`, raíz `apps/academy`. Previews → Supabase staging; producción solo con autorización de Renzo.

```bash
npm install && npm run build && npm test
ACADEMY_QA_BASE_URL=http://127.0.0.1:4180 node ../../tests/e2e/academy-app-visual-mock.mjs   # con `npx vite preview --port 4180`
```
