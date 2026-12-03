# Auditoría independiente de validación R27

Fecha de revisión: 3 de diciembre de 2026. Estado observado del commit `1c6966bdbf6d23f9abee2038cfd4ad05f25b74cb`; los resultados no aceptan una modificación posterior.

La revisión está implementada y sus bytes locales son coherentes, pero **R27 todavía no es una entrega aceptada**. La ejecución CI `47018775955` terminó con fallos reales; no debe presentarse como pendiente ni aprobada.

El catálogo, el HTML principal del repositorio y el archivo de `dist` corresponden al build `6f85bc0bf4f5d84f86ee4484982ac47c938b0bf1d2339add069114b97639d308`, SHA-256 del HTML `7ad20e8ee987d7a85e944277efd6b89133a9012d2aa38c741b8cbafe4f929bf9`, con 9.311.159 bytes. Recalculé el build desde los 218 archivos de entrada del commit, sin depender de un directorio de trabajo mutable. Conté 145 archivos JavaScript y 32 ejemplos incorporados.

La copia accesible como `/workspace/Analizador_YuGiOh.html` sigue siendo R26, SHA-256 `883f835fe40c4ff6b5b3181aedf8447b8bf2580ae5f652e1e227d712554f89c2`. Esto conserva la entrega aceptada anterior; no hay que etiquetar ese enlace como R27 sin sustituirlo y verificarlo después de la nueva aceptación.

## Qué evidencia existe

- La GUI final postguard pasó 36 comprobaciones sobre el HTML R27 exacto, incluidos dos tabs con IndexedDB nativo, ausencia de errores JavaScript y conservación de bytes.
- Informes de módulos revisados: estadísticas históricas de ejecución 10/10, decisiones de identidad 19/19, Rush Legend 20/20 y protección de recuperación 9/9. Son pruebas de fuente y contratos específicos; no equivalen al CI completo.
- Dos informes independientes suman seis escenarios de recuperación y marcadores base. Su ámbito no es una prueba en dispositivos físicos.
- La ejecución local amplia anterior corresponde al build preguard `32cb879…`: 63/64 grupos y un fallo en una comparación entre arrays de VM distintas. La normalización del fixture conservó los IDs esperados y el grupo aislado pasó 28/28. El resultado original se conserva. No atribuir 64/64 ni ese build a los bytes postguard.
- El runner R27 conserva exactamente los argumentos y el orden de los 106 comandos de R26 y añade siete: 113 comandos, más sintaxis y conservación del HTML, 115 grupos. El workflow conserva sus bytes de R26.

## Bloqueo de aceptación encontrado

El resumen compacto remoto está vinculado al commit, build, ejecución y SHA correctos. Indica 115 grupos y estos tres fallos:

1. `unresolved_source_audit`.
2. `catalogue`.
3. `context_in_browser`.

El resumen permite contabilizar 112 grupos sin fallo. No se descargaron las filas individuales ni el informe remoto completo, ni se recomputó su hash anunciado. Las puertas de arranque de los tres motores, idempotencia y comparación del build pasaron; la compatibilidad estricta se omitió tras el fallo de la batería y la publicación no se aprobó.

El auditor de fuentes conserva una comprobación literal de 51 desconocidos anteriores a R27. Debe contrastar los 51 históricos, los 48 registros revisados y los tres desconocidos actuales, no limitarse a cambiar el número esperado. El harness de `catalog_probe.py` no proporciona WebCrypto ni los globales necesarios para el binder histórico actual; necesita confirmarse ejecutando la suite y corregirse sin desactivar la integridad. La causa del fallo de contexto requiere el informe o una reproducción; no se deduce de su nombre.

## Cuánto puede afirmarse

La última entrega aceptada sigue siendo R26: **27 de 32 criterios operativos, 84,375 % de ese listado**. C27 y C28 son elegibles para cierre documental después de completar la aceptación R27: entonces serían **29/32, 90,625 % del listado operativo**. Esa posibilidad no está cerrada en el estado auditado.

C27 documenta decisiones sobre 98 identidades y 32 propuestas; no resuelve oficialmente las 98 identidades. C28 contrasta los 51 monstruos, completa 48 y conserva tres exclusiones justificadas; no obliga a inventar valores para los otros tres. C29, C30 y C31 siguen pendientes: disponibilidad y reglas particulares por formato, tecnologías de asistencia y equipos físicos.

El cociente de criterios y el número de tests no son porcentajes de cobertura de todo Yu-Gi-Oh!, de esfuerzo ni de tiempo restante. La estimación global independiente anterior —alrededor del 85 %, intervalo orientativo 80–90 % para el analizador HTML de alcance declarado— puede mantenerse como estimación de madurez. Esta auditoría no mide un nuevo porcentaje global exacto ni justifica aumentarlo por aprobar o documentar casos.

## Qué debe terminarse para cerrar esta entrega

Primero, resolver y reproducir los tres fallos sin retirar pruebas o gates anteriores; después reconstruir el HTML y obtener el CI completo y la compatibilidad estricta. Tras la publicación hay que recuperar de forma independiente el manifiesto del feed y los bytes del HTML y compararlos. Sólo entonces corresponde actualizar los documentos de estado, aceptación, criterios e índice de evidencia, y preparar el enlace HTML de entrega.

Los documentos vigentes aún describen correctamente la aceptación R26. Para cerrar R27 deben concordar README, ESTADO_PROYECTO, DESARROLLO, ALCANCE_COMBOS, pendientes R27, evidence/README, release-acceptance, remote-acceptance, project-criteria e índice revision27. Hay que conservar los documentos históricos y los intentos fallidos. Las cifras 108/143/51 de R26 no deben sustituirse dentro de su archivo histórico.

El borrador de entorno guardado y pendiente de publicación es una cuestión de recuperación del espacio de desarrollo. No equivale a aplicar una configuración al ordenador actual y no es un requisito del producto HTML. Las pruebas físicas y de tecnologías de asistencia sí son criterios de producto pendientes; la plantilla manual vacía no los acredita.

Detalle verificable: [assessment.json](assessment.json).
