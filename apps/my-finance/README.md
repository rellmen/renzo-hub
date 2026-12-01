# My Finance · app independiente de Rise

Finanzas personales y ZZP (Nodalys) de Renzo, separada de Rise con su propio dominio y su propia
navegación. Decisión de Renzo (01-12-2026): opción A en todo (carpeta en este repo, misma base
Supabase, Turnos dentro de Ingresos, facturas ZZP creadas aquí con PDF, repo a privado).

## Estructura

| Pestaña | Qué responde | Contenido |
| --- | --- | --- |
| Inicio | ¿Cómo voy este mes? | Balance del mes, ingresos/gastos 6 meses, gasto por categoría, presupuesto de la semana, nómina DHL, cargos fijos, lo que hay que apartar del ZZP, cierre del mes |
| Movimientos | ¿En qué se va el dinero? | Categorías (editar uno o todos los de un comercio), Fijos, Presupuesto (mié a mar), Reglas, Importar ING/Revolut |
| Ingresos | ¿Cuánto entra y cuadra? | Resumen (neto por mes, semana a semana, conciliación con el banco, otros ingresos), Nóminas (revisión y PDF), Subir nómina, Turnos |
| ZZP | ¿Cuánto gano de verdad y cuánto debo? | Resumen, Facturas (serie NOD-CLI-AAAA-NNN, PDF), Gastos con BTW, BTW por trimestre (plazo y marca de declarado), Horas con temporizador Empezar/Terminar y registro a mano desde-hasta (urencriterium 1.225 h) |
| Patrimonio | ¿Cuánto tengo? | Patrimonio neto y su evolución, cuentas, inversiones y deudas, objetivos |
| Ajustes | | Datos de la empresa para las facturas, % de reserva, sesión |

Móvil: barra inferior de 5 pestañas. Ordenador (≥1024 px): barra lateral y paneles en cuadrícula.

## Código

- `src/` es la app (Vite + React 19 + Tailwind 4 + Recharts). Alias `~/`.
- Reutiliza sin copiar la capa de datos y los componentes auditados de Rise (`apps/rise-react/src`, alias `@/`):
  acceso, movimientos, categorías, presupuesto, fijos, patrimonio, objetivos, nóminas, turnos e importador.
  Las claves de React Query son las mismas que en Rise.
- ZZP: `src/lib/zzp.ts` (lógica pura, tests) y `src/lib/zzp-records.ts` (lectura/escritura).
  Registros en `hub_records` con `domain = money` y `record_type` `zzp_settings`, `zzp_invoice`,
  `zzp_expense`, `zzp_hours`, `zzp_vat_filing`, `zzp_timer` (temporizador en marcha, uno como máximo, id estable). **Sin migraciones**: RLS por dueño existente.
  Escrituras con control de versión (`updated_at`); ajustes y BTW declarado con id estable.
- Facturas en PDF generadas en el navegador (`src/lib/invoice-pdf.ts`, jsPDF).
- Gráficas: paleta validada con la guía de visualización (modo oscuro, todo PASS).

## Entornos

- Proyecto Vercel `rise-my-finance` (prj_SthvcQHzqLa1SbqaP981b3PUMH0J), creado el 01-12-2026 con variables de Preview apuntando a staging. Producción prevista (raíz `apps/my-finance`), dominio `rise-my-finance.vercel.app`, Supabase `mgncykyrhavpepfggmng`.
- Previews: cualquier `rise-my-finance-*.vercel.app` se trata como staging (`nocturne-environment.mjs`) y solo acepta Supabase staging `zpueziugbezqxompwsol`.
- Variables: `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY` del entorno; `SUPABASE_SECRET_KEY` solo si se quiere subir nóminas desde esta app.

## Notas de despliegue

El `.vercelignore` de la raíz excluye cualquier carpeta `scripts/`, `tests/` o `tools/`: por eso el paso previo de compilación vive en `prebuild/`.

## Comandos

```sh
npm install --legacy-peer-deps
npm run dev      # http://localhost:5173
npm test         # vitest
npm run build    # tsc + vite build
```
