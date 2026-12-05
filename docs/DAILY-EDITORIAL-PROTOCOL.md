# Rise Desk · Protocolo editorial diario («Hoy»)

Versión 1 · 05-12-2026 · Para ChatGPT (y Claude) al publicar en Rise Desk.
App: https://rise-desk-pi.vercel.app · Supabase `mgncykyrhavpepfggmng` · Contrato técnico: `docs/AGENT-PROTOCOL.md`.

Rise Desk muestra cada mañana un periódico personal, **Hoy**, con lo publicado para la fecha editorial
del día. Este documento dice cómo publicar para que cada informe caiga en su sección, se lea completo
dentro de la app y no se duplique. **No hay funciones ni tablas nuevas:** se publica con
`hub_agent.feed_publish` como hasta ahora. La app se actualiza sola: no hace falta redesplegar nada.

---

## 1. Reglas de oro

1. **Fecha editorial = `feed_date`** (AAAA-MM-DD, Europe/Amsterdam). Si no se envía, la base usa la fecha
   de hoy en Amsterdam. La portada de Hoy muestra solo `feed_date` = hoy. Lo anterior pasa al Archivo a
   medianoche. Una edición vacía se queda vacía: nunca se rellena con días anteriores.
2. **El informe se lee en Rise Desk.** Todo el texto va en `body_md` (Markdown, máximo 20.000 caracteres).
   **No** se enlaza a Notion para leerlo: la app oculta cualquier enlace a notion.so, notion.site o
   notion.com, en `url` y dentro del texto. Notion puede seguir siendo copia, nunca acceso de lectura.
3. **`url` es la fuente original** (la oferta, el artículo, el informe oficial). Si no hay fuente única,
   déjalo vacío y pon las fuentes en el texto.
4. **Nada inventado.** Sin titulares engañosos ni relleno. Si no hay nada relevante, no se publica.
5. **Repetir no duplica.** El `run_key` hace idempotente cada tanda y el `dedupe_key` cada publicación.
   Republicar no cambia lo que Renzo ha leído, guardado o archivado.

## 2. Categorías: `topic` exacto

Escribe `topic` exactamente con uno de estos valores (minúsculas, sin acentos):

| Sección en Hoy | `topic` | `kind` habitual | Prefijo de `run_key` |
|---|---|---|---|
| Actualidad | `actualidad` | `news`, `report` | `news-` |
| Empleo | `empleo` | `report` + `job` | `employment-` |
| ZZP | `zzp` | `report` + `zzp` | `zzp-` |
| Freelance | `freelance` | `report` + `freelance` | `freelance-` |
| Negocios e IA | `negocios-ia` | `report`, `news` | `business-` |
| Inteligencia profesional | `inteligencia-profesional` | `report` | `career-` |
| Investigaciones especiales | `investigacion` | `report` | `research-` |
| Seguimiento personal | `seguimiento` | `report`, `note` | `followup-` |

- `run_key` = prefijo + fecha: `employment-2026-12-05`, `business-2026-12-05`, `career-2026-12-07`.
  Semanales también valen como `business-2026-w49`. Una tanda manual o una segunda tanda del mismo día:
  añade un sufijo (`research-2026-12-05-salarios`, `zzp-2026-12-05-tarde`).
- Se siguen aceptando los valores antiguos (`Negocio`, `carrera`, `business`…), pero usa los de la tabla.
- Pruebas técnicas: `topic: "integracion"` o la etiqueta `prueba-tecnica`, o `run_key` que empiece por
  `connector-test`. Nunca salen en el periódico; se ven en Archivo y Actividad.

## 3. Calendario editorial (horas de inicio, Europe/Amsterdam)

| Publicación | Frecuencia | Inicio | `topic` / prefijo |
|---|---|---|---|
| Radar de empleo | Diaria | 08:00 | `empleo` / `employment-` |
| Radar ZZP | Diaria | 09:00 | `zzp` / `zzp-` |
| Freelance Hunter | Diaria | 10:00 | `freelance` / `freelance-` |
| Seguimiento personal | Lunes a viernes | 11:00 | `seguimiento` / `followup-` |
| Negocios e IA | Sábados | 10:00 | `negocios-ia` / `business-` |
| Inteligencia profesional | Lunes | 08:00 | `inteligencia-profesional` / `career-` |

Al final de Hoy, «Previsto hoy» marca cada una como **Pendiente** (antes de su hora y durante 3 h de
margen), **Publicada** (hay un informe de su categoría o algo con su prefijo de `run_key`), **Retrasada**
(3 h después sin informe) o **Error de publicación** (solo si existe una ejecución de ese día cuyo resultado
trae `status: "error"` o un campo `error`; hoy `feed_publish` solo registra éxitos, así que en la práctica no
aparece). Investigaciones y otros informes manuales salen en Hoy si su `feed_date` es hoy.

## 4. Titulares, resúmenes y destacado

- **`title`**: claro y concreto, 40 a 90 caracteres, sin mayúsculas sostenidas ni clickbait.
  Radar: `Radar de empleo · 5 de diciembre: 3 vacantes encajan en Eindhoven`.
  Oportunidad: `Empresa · Puesto (lugar, horas)` → `Thermo Fisher · Inventory & Analytics Specialist (Eindhoven)`.
- **`summary`** (entradilla): 1 o 2 frases, 120 a 280 caracteres. Qué ha pasado y por qué le importa a Renzo.
- **`relevance`** 0..100. Ordena dentro de la edición y elige el destacado.
- **En portada** va la publicación con más puntos: etiqueta `destacado` (+1000) + `relevance` (50 si falta)
  + 30 si es informe. Usa `destacado` como mucho en una publicación al día y solo si de verdad es lo más
  importante; si no, deja que decida la relevancia.
- **Tiempo de lectura**: lo calcula la app (220 palabras/min). No lo escribas.

## 5. Estructura Markdown de los informes (`kind: "report"`)

Usa títulos `##`, párrafos cortos, listas y tablas GFM. Sin HTML (se ignora) ni imágenes (no se muestran).

~~~markdown
## Resumen
Dos o tres frases con lo esencial.

## Indicadores
```indicadores
Vacantes revisadas | 12 | +4 | frente a ayer
Encajan con tu perfil | 3 | -1 |
Salario medio | 3.450 € | +2% | bruto mensual
```

## Detalle
| Empresa | Puesto | Lugar | Salario | Requisitos |
|---|---|---|---|---|
| Thermo Fisher | Inventory & Analytics Specialist | Eindhoven | 3.400 a 4.100 € | SAP, Power BI, inglés C1 |

> Cita o matiz importante, si lo hay.

## Acciones recomendadas
- Aplicar a Thermo Fisher antes del martes 8
- Actualizar el CV con el certificado PL-300

## Borrador de propuesta
```borrador
Hola, me interesa el proyecto de conciliación en Excel. Tengo experiencia con Power Query y SAP…
```

## Fuentes
- [Vacante en LinkedIn](https://www.linkedin.com/jobs/view/…)
- [CBS · Vacatures](https://www.cbs.nl/…)
~~~

Bloques especiales que la app reconoce:

| Bloque | Cómo se escribe | Cómo se ve |
|---|---|---|
| Indicadores económicos | bloque de código con lenguaje `indicadores` (o `kpi`); una línea por indicador: `Etiqueta \| Valor \| Variación \| Nota`. Variación con `+` sale en verde y con `-` en rojo, siempre con el texto | Tarjetas de cifras |
| Acciones recomendadas | título `## Acciones recomendadas` (también `Próximos pasos`, `Qué hacer`, `Siguientes pasos`) y debajo una lista | Panel con botón «Tarea» por acción. Las 3 primeras de los informes del día salen en «Prioridades del día» |
| Borradores copiables | bloque de código con lenguaje `borrador`, `propuesta`, `plantilla` o `mensaje` | Recuadro con botón Copiar |
| Tablas | GFM, máximo 6 columnas; textos cortos en celdas | En el móvil el texto se parte y la tabla se desplaza si hace falta |
| Fuentes | enlaces http(s) en el texto y/o lista final `## Fuentes` | Lista «Fuentes» al final del artículo, sin duplicados ni Notion |

Acciones: una línea, empieza por verbo, máximo 200 caracteres, accionables por Renzo. Convertir una acción
en tarea no duplica (clave `accion:<id>:<hash>`), aunque se pulse dos veces o desde dos sitios.

## 6. Radares: informe + oportunidades

Un radar (empleo, ZZP, freelance) se publica en **una sola llamada** con el mismo `run_key` para todo:

- **1 informe** `kind: "report"` con `topic` de la sección: el artículo principal (resumen, tabla, acciones).
- **N oportunidades** `kind: "job"`, `"zzp"` o `"freelance"`, una por oferta, con `url` = oferta original,
  `summary` = condiciones en una línea y, si hay más, `body_md` corto con **Condiciones**, requisitos,
  plazo y tarifa/salario.

La app enlaza informe y oportunidades por `run_key`: las oportunidades salen **dentro del artículo**
(«Oportunidades de este informe») y no se repiten sueltas en la portada. Una oportunidad con un `run_key`
sin informe sale en su sección como oportunidad suelta. Renzo puede consultarla, abrir la fuente,
guardarla, crear una tarea o descartarla (descartar = archivar; no se borra y se puede restaurar).

**`dedupe_key` de una oportunidad** (obligatorio, estable entre días): `<kind>:<portal>:<id de la oferta>`,
por ejemplo `job:linkedin:4012345678`, `zzp:werkzoeken:16355271`, `freelance:upwork:~01abc`. Si no hay id,
`<kind>:url:<url sin parámetros>`. Así una oferta que sigue abierta mañana **no se vuelve a publicar**:
la base la reconoce y la cuenta como duplicado.

## 7. Actualizaciones relevantes

Una oportunidad antigua solo vuelve a destacarse si cambia algo importante (salario o tarifa, plazo,
requisitos, modalidad). No se republica solo porque siga existiendo. Para una actualización relevante:

- publica una **publicación nueva** en la edición del día, mismo `kind` y `topic`, con
  `dedupe_key` = la clave original + `:upd:` + fecha (`job:linkedin:4012345678:upd:2026-12-09`),
- etiqueta `actualizacion`,
- `title` que diga qué cambia (`Thermo Fisher sube el salario: 3.600 a 4.300 €`) y en `body_md` el antes y el
  después.

La publicación original no se toca (lectura, guardado y archivo de Renzo intactos). En Hoy sale con la
marca «Actualización».

## 8. Investigaciones especiales

`kind: "report"`, `topic: "investigacion"`, `run_key: research-AAAA-MM-DD-tema`, `feed_date` = el día en que
se entrega. Estructura: Resumen, Contexto, Hallazgos (con tablas), Implicaciones para Renzo, Acciones
recomendadas, Fuentes. Si es lo más importante del día, puede llevar `destacado`.

## 9. Ejemplos completos (sin secretos)

Siempre con el rol restringido:

```sql
begin; set local role hub_agent;
select hub_agent.feed_publish('<json>'::jsonb);
commit;
```

**Radar de empleo con dos oportunidades**

```json
{
  "actor": "chatgpt",
  "run_key": "employment-2026-12-07",
  "items": [
    {
      "kind": "report", "topic": "empleo", "feed_date": "2026-12-07", "relevance": 80,
      "dedupe_key": "report:employment:2026-12-07",
      "title": "Radar de empleo · 7 de diciembre: 2 vacantes encajan en Eindhoven",
      "summary": "Revisadas 14 ofertas de inventario y supply chain; Thermo Fisher y JBT Marel encajan con SAP y Power BI.",
      "source_name": "ChatGPT · LinkedIn, Indeed",
      "tags": ["empleo", "eindhoven"],
      "body_md": "## Resumen\nDos vacantes encajan…\n\n## Detalle\n| Empresa | Puesto | Salario |\n|---|---|---|\n| Thermo Fisher | Inventory & Analytics Specialist | 3.400 a 4.100 € |\n\n## Acciones recomendadas\n- Aplicar a Thermo Fisher antes del martes 8\n\n## Fuentes\n- [LinkedIn](https://www.linkedin.com/jobs/view/4012345678)"
    },
    {
      "kind": "job", "topic": "empleo", "feed_date": "2026-12-07", "relevance": 85,
      "dedupe_key": "job:linkedin:4012345678",
      "title": "Thermo Fisher · Inventory & Analytics Specialist (Eindhoven)",
      "summary": "40 h, híbrido, 3.400 a 4.100 € brutos. SAP y Power BI.",
      "url": "https://www.linkedin.com/jobs/view/4012345678",
      "source_name": "LinkedIn",
      "body_md": "**Condiciones:** indefinido, 40 h, híbrido.\n**Requisitos:** SAP MM, Power BI, inglés C1.\n**Plazo:** 15-12-2026."
    },
    {
      "kind": "job", "topic": "empleo", "feed_date": "2026-12-07", "relevance": 70,
      "dedupe_key": "job:linkedin:4019999999",
      "title": "JBT Marel · Order Fulfillment Specialist (Boxmeer)",
      "summary": "Sin salario publicado. MRP y neerlandés deseable.",
      "url": "https://www.linkedin.com/jobs/view/4019999999",
      "source_name": "LinkedIn"
    }
  ]
}
```

**Actualización relevante de una oportunidad**

```json
{
  "actor": "chatgpt",
  "run_key": "employment-2026-12-09",
  "items": [{
    "kind": "job", "topic": "empleo", "feed_date": "2026-12-09", "relevance": 80,
    "dedupe_key": "job:linkedin:4012345678:upd:2026-12-09",
    "tags": ["actualizacion"],
    "title": "Thermo Fisher amplía el plazo al 22 de diciembre y sube el salario",
    "summary": "Antes 3.400 a 4.100 €; ahora 3.600 a 4.300 €. Plazo ampliado una semana.",
    "url": "https://www.linkedin.com/jobs/view/4012345678",
    "body_md": "| | Antes | Ahora |\n|---|---|---|\n| Salario | 3.400 a 4.100 € | 3.600 a 4.300 € |\n| Plazo | 15-12 | 22-12 |"
  }]
}
```

**Investigación especial destacada**

```json
{
  "actor": "chatgpt",
  "run_key": "research-2026-12-07-salarios-inventario",
  "items": [{
    "kind": "report", "topic": "investigacion", "feed_date": "2026-12-07", "relevance": 90,
    "tags": ["destacado", "salarios"],
    "dedupe_key": "report:research:salarios-inventario-2026-12",
    "title": "Cuánto se paga el control de inventario en Noord-Brabant en 2026",
    "summary": "Comparativa de 40 ofertas: mediana de 3.300 € y una prima clara por Power BI.",
    "body_md": "## Resumen\n…\n\n## Indicadores\n```indicadores\nMediana | 3.300 € | +4% | interanual\n```\n\n## Acciones recomendadas\n- Pedir 3.500 € como mínimo en la próxima entrevista\n\n## Fuentes\n- [CBS](https://www.cbs.nl/…)"
  }]
}
```

## 10. Verificación tras publicar

1. La respuesta de `feed_publish` debe ser `{"status":"published","new":N,…}`. Repetir la misma llamada
   devuelve `already_published`; una oferta ya conocida en otra tanda suma en `duplicates`.
2. Consulta de control (solo lectura, como owner del conector):
   ```sql
   select feed_date, kind, topic, run_key, title, length(body_md) as chars
   from public.hub_feed_items where run_key = 'employment-2026-12-07' order by created_at;
   ```
   Comprueba: `feed_date` correcto, `topic` de la tabla del apartado 2, un solo `report` por radar, `url`
   sin Notion, `body_md` con las secciones del apartado 5.
3. En la app (Renzo): la publicación aparece en Hoy en menos de 15 s sin recargar, en su sección; el
   informe se abre entero; las oportunidades salen dentro del informe; las acciones aparecen en
   «Prioridades del día».
4. Si algo falla, no republiques con otro `run_key` para «arreglar»: avisa en una tarea para Claude
   (`hub_agent.task_upsert`, `assignee: "claude"`).

## 11. Límites conocidos

- `body_md` admite como máximo 20.000 caracteres: un informe más largo se divide en dos publicaciones
  (`… (1/2)`, `… (2/2)`) con el mismo `run_key` en una sola llamada.
- `feed_publish` no modifica el texto de una publicación existente (solo `summary` y `relevance` si Renzo aún
  no la ha leído). Para corregir un informe ya publicado, usa una actualización (apartado 7) o pide a
  Claude que lo archive.
- No hay registro de ejecuciones fallidas: «Error de publicación» solo aparecerá si en el futuro se añade.
