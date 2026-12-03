# Comprobación complementaria con actualización real

Se ejecutó una única comprobación manual del analizador usando el control **Buscar y aplicar datos**, con sus transportes de producción. El documento inicial se sirvió desde los bytes exactos del HTML R27; las fuentes se consultaron mediante `fetch` real, con TLS y política de red sin cambios. No se cumplieron respuestas de API, CDB ni listas con datos de prueba.

**Datos y listas: comprobación satisfactoria.** Hubo 14 solicitudes GET y 14 respuestas HTTP 200. El catálogo temporal pasó de **21.986 a 22.021 registros (+35)**. Se instaló el commit BabelCDB `8a1be306f427df0fb8177c3bfddc93300e5e46dc` y el hash activo `ccf64177c1edd7f733de7fbd6f96e48199324f1f9310d423cb21aa983339eb7b` quedó guardado en IndexedDB nativo, con la referencia base anterior disponible. Los cinco CDB suman 11,892,736 bytes según los recibos de la aplicación. La integridad la comprobó el actualizador real con SQLite/WebCrypto; este auditor no descargó por segunda vez cada cuerpo para rehacer sus hashes.

Se conservaron **48 estadísticas históricas aplicadas**, **tres monstruos con estadísticas desconocidas** y **98 identidades sin cotejo**. Son contadores del catálogo actualizado en un contexto temporal; el HTML entregado sigue incorporando 21.986 registros y no se modificó.

TCG, OCG y GOAT se descargaron y guardaron desde LFLists `dc884d8d5bb0c9375513ec8c0208feda229cbba8`. TCG y OCG informan una fuente técnica comprobada. GOAT conserva **PENDING_EFFECTIVE_DATE**: la fuente sólo precisa `2005-04`, sin fecha efectiva diaria. Ninguna de las tres declara vigencia oficial demostrada ni certificación oficial.

**Programa: se rechazó un feed anterior.** El coordinador completo devolvió `CHECK_COMPLETE_WITH_PENDING` / `pass:false` porque la comprobación del programa devolvió `OLDER_RELEASE`. Los componentes catálogo y listas sí devolvieron `pass:true`. Este rechazo evita una descarga o instalación de una versión anterior; no demuestra fallo de transporte de datos ni publicación de R27. No se inició otra comprobación para cambiar ese resultado.

El HTML corresponde al commit `d85d235fd2dd1aa40ba7eb80607492d32311efeb`, build `32bf641f5ecfc91f1fcbec6d1be6e31f1cf849f6bc2c90f1978d3d6acafd4c12`, SHA-256 `5824aebacec17c8f4cc3fa3d64cf165d5f37564af3435e83047227a5cb0893e5`. La operación duró 22.34 segundos. No hubo errores JavaScript; HEAD, estado Git y HTML permanecieron intactos. Las escrituras quedaron en el IndexedDB del contexto desechable y se descartaron al cerrarlo. No se probó restauración tras recarga.

Esta comprobación usó un **origen HTTPS controlado**, no `file://`, equipo físico ni tecnología de asistencia. No demuestra actualización desde todos los orígenes de archivo ni autenticidad de disponibilidad/reglas oficiales. No se implementaron ni revalidaron efectos o perfiles causales de las cartas nuevas. Tampoco sustituye los 115 grupos de CI, sus puertas entre motores, la comprobación independiente del feed o el cierre de criterios.

Resultados: [assessment.json](assessment.json), [registro original](result.json), [red real](network-events.json) y [script ejecutado](run_live_update.py).
