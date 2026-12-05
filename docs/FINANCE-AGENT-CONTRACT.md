# Contrato de integración · My Finance (Rise Finance) · `finance-agent` v1

Para que ChatGPT (o Claude) publique **revisiones financieras semanales, estimaciones y previsiones** sin tocar
nunca ingresos, gastos, nóminas ni transacciones reales confirmadas por Renzo.

| | |
| --- | --- |
| Proyecto Supabase | **Renzo Hub `mgncykyrhavpepfggmng`** (producción). Staging `zpueziugbezqxompwsol` está pausado |
| Migración | `supabase/pending/20261205120000_finance_agent.sql` · rollback `…finance_agent.rollback.sql` |
| Estado | **Aplicada en producción el 05-12-2026** con autorización de Renzo («Autorizo los 3»). Verificada con una prueba que se deshace sola: publish, `already_published`, rechazo de `actual`, sin acceso a `hub_records` ni nóminas, 276 `bank_tx` intactos |
| Rol | `finance_agent` (sin login, sin privilegios sobre tablas; solo EXECUTE en sus funciones) |
| Dónde escribe | `public.hub_records`, `domain = 'money'`, `source = 'automation'`, `record_type` = `finance_review`, `finance_estimate` o `finance_agent_run`. Tipos nuevos, sin uso previo |
| Qué no toca nunca | `bank_tx`, `payroll_*`, turnos, ZZP (`zzp_*`), patrimonio, objetivos y cualquier otro registro. Tampoco puede leerlos |

## 1. Llamada

```sql
begin;
set local role finance_agent;
select finance_agent.publish('{ ... }'::jsonb);
commit;
```

Una llamada = una transacción: o se escribe todo o nada. `set local role finance_agent` es obligatorio (el conector de
ChatGPT entra como propietario de la base; sin esa línea nada le impide otra SQL).

## 2. `finance_agent.publish(payload)`

```json
{
  "actor": "chatgpt",
  "run_key": "cfo-2026-w49",
  "reviews": [
    {
      "week": "2026-W49",
      "period_start": "2026-11-30",
      "period_end": "2026-12-06",
      "title": "Revisión semana 49",
      "summary": "Gasto en supermercado por encima del presupuesto semanal.",
      "body_md": "## Resumen\n…tablas y fuentes en Markdown…",
      "highlights": ["Supermercado +18 % sobre presupuesto", "Sin cargos fijos nuevos"],
      "metrics": {"spent_estimate": 312.5, "budget": 260}
    }
  ],
  "estimates": [
    {"kind": "estimate", "stream": "salary", "period_month": "2026-12", "net_amount": 2450, "description": "Nómina DHL diciembre (estimada)", "assumptions": "4 semanas, sin horas extra"},
    {"kind": "forecast", "stream": "zzp", "period_month": "2027-01", "net_amount": 800, "low": 500, "high": 1100}
  ]
}
```

| Campo | Regla |
| --- | --- |
| `actor` | `chatgpt`, `claude` o `automation`. `renzo` no está permitido |
| `run_key` | Obligatorio, ≤200. `cfo-AAAA-wNN` (semanal) o `cfo-AAAA-MM-DD`. El mismo en cada reintento |
| `reviews[]` (≤10) | `week` obligatorio `AAAA-Www`. `title` ≤300, `summary` ≤2000, `body_md` ≤50000, `highlights` array, `metrics` objeto. `dedupe_key` opcional (por defecto `review:<week>`) |
| `estimates[]` (≤60) | `kind` `estimate` o `forecast` (**nunca** `actual`). `stream`: `salary`, `zzp`, `freelance`, `other`, `expenses`, `savings`, `net_worth`. `period_month` `AAAA-MM`. Importes (`gross_amount`, `net_amount`, `amount_excl_vat`, `vat_amount`, `low`, `high`): número JSON ≥ 0. `dedupe_key` opcional (por defecto `<kind>:<stream>:<period_month>`) |
| Desconocido | Omitir el campo. **Nunca 0 para «no sé»** (los importes de texto o negativos se rechazan) |

Todo se guarda como `status = 'pending_review'`, `requires_review = true` y con el aviso «Estimación de IA pendiente de revisión».

### Respuesta

```json
{"status":"published","run_key":"cfo-2026-w49","new":3,"updated":0,"unchanged":0,"kept_reviewed":0}
{"status":"already_published", ...}            // mismo actor + run_key: no escribe nada
```

| Contador | Significa |
| --- | --- |
| `new` | Registro nuevo |
| `updated` | Ya existía, seguía pendiente de revisión y cambió: se refresca |
| `unchanged` | Ya existía igual |
| `kept_reviewed` | Renzo ya lo revisó (`requires_review = false`, `status` confirmed/accepted/rejected/dismissed o `reviewed_at`): **no se toca** |

Errores: excepción con mensaje `finance_agent: …` y no se escribe nada. Límite: 20 tandas por hora.

## 3. Otras funciones

| Función | Para qué |
| --- | --- |
| `finance_agent.list('{"record_type":"finance_estimate","limit":50}')` | Lee **solo** sus propios registros (título, estado, si está revisado, dedupe_key, run_key) |
| `finance_agent.contract()` | Versión del contrato |

## 4. Permisos

| Rol | Puede | No puede |
| --- | --- | --- |
| `finance_agent` | Ejecutar `publish`, `list`, `contract` | Leer o escribir cualquier tabla; llamar a funciones internas (`put`, `owner`…) |
| `authenticated` (Renzo en la app) | Leer y revisar los registros por la RLS de `hub_records` (dueño) | Ejecutar `finance_agent.*` |
| `anon` | Nada | Nada |

## 5. Verificación

1. Local: `tests/db/finance-agent/run.sh` (Postgres 16, réplica de `hub_records`): 22 comprobaciones + rollback.
2. Producción, tras la autorización: prueba que se deshace sola (publish, repetir `run_key`, `kept_reviewed`, sin acceso a `bank_tx`) y advisors de seguridad.
3. Primera prueba de ChatGPT: `run_key = "cfo-connector-test-1"` con una estimación `forecast`; repetir y comprobar `already_published`; `finance_agent.list()` debe devolverla.

## 6. Pendiente (no incluido)

My Finance todavía no muestra estas revisiones ni tiene el botón «Revisar/Aceptar». Hasta entonces se ven con
`finance_agent.list()` o en la base. Propuesta: pestaña «Revisiones IA» en Inicio de My Finance.
