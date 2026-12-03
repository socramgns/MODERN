# Auditoría de autoactualización y datos · R27

La estructura de actualización está implementada y conserva la entrega en un HTML. La revisión candidata todavía no está aceptada: el recibo remoto del commit `1c6966bdbf6d23f9abee2038cfd4ad05f25b74cb` informa tres grupos fallidos de 115: `unresolved_source_audit`, `catalogue` y `context_in_browser`. El build y SHA del resumen coinciden. La puerta estricta entre motores quedó omitida y la publicación no está aceptada. Esta auditoría no descargó el informe remoto completo ni atribuye al candidato el CI anterior de R26.

## Qué está construido

| Área | Evidencia y comportamiento |
| --- | --- |
| Archivo único | El HTML incluye catálogo, motor y parser SQLite/WASM; el usuario no necesita CLI ni backend. |
| Actualización de datos | Lee cinco CDB técnicos, usa commit inmutable o doble lectura raw y valida candidatos. Conserva IDs y versiones anteriores. |
| Nuevas cartas | Añade IDs nuevos desde `cards.cdb`; actualiza las identidades retenidas de las demás fuentes. No importa automáticamente nuevas identidades Rush, Skills ni no oficiales. |
| Restricciones | Proveedores automáticos revisados TCG, OCG y GOAT; precisión mensual conservada y estados de fallo/caché separados. |
| Persistencia | IndexedDB, transacciones, revisiones CAS, copia anterior y recuperación. R27 corrige la restauración desde pestañas desactualizadas. |
| Programa HTML | Comprueba repositorio/canal, revisión, manifiesto, tamaño, SHA y build; ofrece un HTML para guardar y abrir. No ejecuta ese código al verificarlo ni sobrescribe automáticamente el archivo abierto. |
| Incertidumbre | Diferencia metadatos técnicos, disponibilidad, fecha efectiva y efectos implementados. Si cambia el texto o los datos de un perfil, no conserva silenciosamente su validez. |

El programador automático requiere HTML abierto, opción activada, conexión y almacenamiento disponible. Consulta inicialmente tras 15 segundos; revisa el estado cada 60 segundos; TTL de 24 horas para catálogo y 6 horas para listas/programa, con reintento de 15 minutos. Estos plazos no son promesas de vigencia oficial. El funcionamiento desde todos los orígenes `file://` y dispositivos físicos sigue sin acreditarse; existe evidencia anterior de HTTP real con CORS/proxy y fuente raw, que no se atribuye a todos los equipos ni al nuevo HTML.

## Qué dicen realmente los datos

El catálogo conserva 21.986 passcodes:21.888 cotejados con fuente técnica y 98 identidades heredadas sin resolver. R27 revisa los 51 monstruos originalmente sin estadísticas: completa 144 campos en 48 y conserva tres desconocidos por conflictos de valores o de tipo. Las 98 decisiones técnicas y 32 propuestas quedan documentadas; hay cero decisiones humanas, cero migraciones y cero identidades oficiales resueltas. La fuente histórica no acredita disponibilidad ni activa efectos.

Rush Legend tiene 1.200 registros retenidos contrastados, 43 marcas Legend y una referencia Lua de 137 IDs. El límite técnico revisado es un monstruo Legend entre Main+Extra, una Mágica y una Trampa. No hay fecha efectiva autenticada, certificación de disponibilidad ni extensión automática a Duel Links Rush.

Hay 10 políticas de construcción y sólo 3 transportes técnicos revisados de restricciones. Las otras siete políticas pueden necesitar snapshots/contextos aportados, pero no tienen por ello un proveedor automático equivalente. Un pool declarado con hash garantiza integridad de esa declaración, no publicación oficial.

El registro de acciones específicas contiene 56 cartas y 123 asociaciones. Son perfiles parciales, separados de las acciones genéricas de Normales. No se interpreta que 21.986 registros de catálogo equivalgan a 21.986 cartas con todos sus efectos ni a cualquier duelo de cualquier formato.

## Lo que falta para cerrar la versión operativa

1. **Entrega R27:** corregir los tres fallos de CI, repetir la batería completa y la puerta entre motores, y verificar por separado manifiesto y bytes publicados. El auditor de fuentes mantiene aún una aserción de 51 desconocidos actuales; debe separar el expediente original de los tres actuales y conservar sus garantías. No presupongo la causa de los otros dos fallos.
2. **C29:** completar fuentes fechadas de disponibilidad y reglas por formato, incluidos Skills, desbloqueos, límites y eventos. El dato técnico Legend no cierra todo este criterio.
3. **C30:** evaluar el flujo completo con tecnologías de asistencia realmente utilizadas y cerrar los fallos encontrados. Los controles automáticos no equivalen a una sesión observada con lector de pantalla.
4. **C31:** registrar y revisar pruebas en equipos físicos y orígenes previstos. La emulación y los tres motores en CI no sustituyen esas pruebas.
5. **Mantenimiento y alcance:** preservar tres estadísticas desconocidas/98 identidades no confirmadas o incorporar evidencia exacta. Los nuevos efectos y familias requieren perfiles revisados; la autoactualización de datos no puede generarlos por sí sola.

La calibración competitiva real no bloquea C32: el usuario eligió mantener la nota provisional y preparar el importador. Tampoco hacen falta un ZIP, backend o instalación de Codex CLI para usar el HTML.

## Cuánto llevamos sin mezclar medidas

La aceptación vigente R26 conserva 27/32 criterios:84,375% del listado. R27 puede llegar a 29/32 —90,625%— después de su aceptación, porque C27 y C28 exigen revisiones documentadas y no que se inventen identidades oficiales ni valores conflictivos. Ahora mismo ese segundo cociente es condicional.

La última estimación global razonada era alrededor del 85%, con intervalo 80–90%. R27 mejora datos y recuperación, pero documentar decisiones no resuelve por sí mismo los pools oficiales, el uso real de tecnologías de asistencia ni los equipos físicos. Es defendible mantener **aproximadamente 85%, con intervalo orientativo 80–90%, para la versión operativa de alcance declarado**, manteniendo el bloqueo de CI visible; no dar un 100% ni un porcentaje exacto de esfuerzo restante. Si la meta se redefine como un motor universal para todas las cartas y formatos, no existe un denominador completo ni un porcentaje verificable para esa meta.

Las referencias de archivo y línea, las cifras y la huella del HTML están en `assessment.json`. Informe de solo lectura; no modificó el repositorio ni hizo peticiones de red.
