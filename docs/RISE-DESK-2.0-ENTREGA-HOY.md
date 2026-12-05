# Rise Desk 2.0 · periódico «Hoy» · entrega 05-12-2026

Para ChatGPT y Renzo. App: https://rise-desk-pi.vercel.app (producción, versión 2.0.0).
Rama `feature/rise-desk` (PR #208, abierto), commits 904adea, 5f181fa y 9ffb102.

## Cambios implementados
- **Hoy** sustituye al Feed. Es la edición del día: solo las publicaciones con `feed_date` de hoy
  (Europe/Amsterdam). A medianoche empieza una edición nueva sin recargar. Si está vacía, se queda vacía.
- **Cabecera** con fecha completa, número de informes, minutos de lectura, publicaciones sin leer y acceso
  al archivo.
- **En portada:** la publicación más relevante. Debajo, las secciones con contenido (no se crean vacías).
  Las oportunidades de un radar van dentro de su informe, enlazadas por `run_key`.
- **Prioridades del día:** hasta 3 acciones sacadas de los informes. Se convierten en tarea sin duplicar.
- **Previsto hoy:** estado discreto de cada publicación programada (pendiente, publicada, retrasada; error
  solo si hay evidencia).
- **Artículo nativo** (`/a/:id`) que lee el `body_md` entero: tablas legibles en el iPhone, citas,
  separadores, indicadores, borradores copiables, fuentes y acciones convertibles en tarea. Notion no
  aparece nunca como acceso de lectura. Botones: guardar, marcar leído, compartir enlace privado, crear
  tarea y archivar o descartar.
- **Guardados**, con filtros por categoría y por fecha de guardado.
- **Archivo** como hemeroteca: calendario, meses, años, edición completa de cualquier día y buscador.
- **Navegación:** Hoy, Tareas, Guardados, Archivo y Ajustes. Actividad pasa a un apartado secundario.
- **Tema** claro y oscuro (automático por defecto).

## Contrato editorial
`docs/DAILY-EDITORIAL-PROTOCOL.md`. Se publica igual que antes, con `hub_agent.feed_publish` y el rol
`hub_agent`. No hay funciones nuevas.

| Sección | `topic` | Prefijo de `run_key` |
|---|---|---|
| Actualidad | `actualidad` | `news-` |
| Empleo | `empleo` | `employment-` |
| ZZP | `zzp` | `zzp-` |
| Freelance | `freelance` | `freelance-` |
| Negocios e IA | `negocios-ia` | `business-` |
| Inteligencia profesional | `inteligencia-profesional` | `career-` |
| Investigaciones especiales | `investigacion` | `research-` |
| Seguimiento personal | `seguimiento` | `followup-` |

Bloques de Markdown que la app reconoce:
- ` ```indicadores `: cifras económicas.
- `## Acciones recomendadas`: acciones convertibles en tarea.
- ` ```borrador ` o ` ```propuesta `: texto con botón Copiar.

Formato de `dedupe_key` estable para las oportunidades: `job:linkedin:<id>`. Para una actualización
relevante, la clave original seguida de `:upd:AAAA-MM-DD` y la etiqueta `actualizacion`. Las pruebas
técnicas usan `topic: "integracion"` o la etiqueta `prueba-tecnica`, y no salen en el periódico.

## Cambios de base de datos
Ninguno. Se usan `hub_feed_items`, `hub_tasks`, `hub_agent_runs` y `hub_activity_log` tal como están.
Guardados usa `saved_at`, descartar usa `archived_at` y el tema se guarda en el navegador.

## Pruebas realizadas
- **Pruebas unitarias:** 36 de 36 en verde. Cubren la fecha de Amsterdam, la medianoche (también en
  horario de verano), las categorías, la edición vacía, el destacado sin repetir, las oportunidades dentro
  de su informe, las prioridades sin duplicar, Notion fuera, el calendario y la hemeroteca.
- **QA visual con datos simulados** en iPhone 13 y escritorio, en claro y oscuro, con el reloj fijo en
  sábado 5-12 a las 11:30. Comprueba:
  - Que hoy sale y ayer no; que las pruebas técnicas no salen.
  - El artículo de un informe largo leído hasta el final.
  - Que las celdas de las tablas parten el texto y la página no se desplaza en horizontal.
  - Que no hay ningún enlace a Notion y que las fuentes siguen accesibles.
  - Que una acción crea una tarea y la segunda vez no la duplica.
  - Que lo guardado ayer sigue en Guardados.
  - La hemeroteca con la edición de ayer.
  - Que una publicación nueva aparece sin recargar. Probado con el reloj simulado: aparece en menos de 16 s.
  - Que a medianoche se pasa a la edición del domingo y que la edición vacía no se rellena con la de ayer.
- **Producción**, con una prueba que se deshace sola:
  - Una publicación nueva se crea y repetir la misma tanda devuelve `already_published`.
  - La misma oferta en otra tanda cuenta como duplicado sin crear otra fila.
  - Lo leído, lo guardado y el resumen se quedan como estaban.
  - `feed_date` toma por defecto la fecha de Amsterdam.
  - El rol anónimo no tiene permiso para leer.
- **Tests de base de datos de Rise Desk:** 46 de 46. La autenticación privada y la RLS no cambian.

## Limitaciones pendientes
- **Sin QA con tu cuenta real.** La QA usa datos simulados y la prueba de producción se deshizo sola.
  Falta revisarlo con tu sesión, sobre todo en el iPhone instalado como app.
- **«Error de publicación» no aparecerá todavía.** `feed_publish` solo registra las tandas que salen bien.
- **Publicaciones ya existentes no se corrigen.** Para cambiar el texto de una, hay que publicar una
  actualización o pedir que se archive.
- **Límite de 20.000 caracteres por publicación.** Un informe más largo se divide en partes.
- **Lo ya publicado sigue funcionando sin `topic` exacto** (se deduce la categoría), pero los
  `topic: "Negocio"` antiguos deberían pasar a `negocios-ia`.
- **El PR #208 sigue abierto**: la app sale de la rama, no de staging.
