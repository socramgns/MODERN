# Estado del proyecto · revisión 26

**R26 aceptada en su alcance operativo.** [Descargar el HTML sin comprimir](https://github.com/socramgns/MODERN/raw/d61648bb184eb0b58fa79c14252ff7c4a052fb61/Analizador_YuGiOh.html?download=1) · [CI remoto](https://github.com/socramgns/MODERN/actions/runs/46215484122). R25.2 conserva [sus documentos originales](../evidence/history/revision25-accepted/archive-manifest.json).

La entrega sigue siendo un HTML único, sin comprimir. Build `900b61991aa2ba6985a8f3aad571313f218ec4645f693b0e40f0c5784789873d`; SHA-256 `883f835fe40c4ff6b5b3181aedf8447b8bf2580ae5f652e1e227d712554f89c2`; **8.814.707 bytes**, **143 archivos JavaScript** y **32 ejemplos**. Los resultados anteriores no se atribuyen a estos bytes.

R26 añade [pools declarados con integridad y recuperación](USO_POOLS_REVISION26.md), [evidencia de 40 renombres técnicos entre 98 IDs heredados](REVISION_IDENTIDADES_R26.md) y correcciones de accesibilidad del panel de actualizaciones. Guardar o recuperar un pool no cambia automáticamente la selección del contexto; usarlo requiere una acción explícita. La sesión comprueba de nuevo su pool seleccionado sin reemplazarlo por uno distinto guardado más recientemente.

La puntuación continúa estructural y provisional por decisión del usuario. El importador de resultados reales se conserva. Catálogo, restricciones, inventario de disponibilidad y efectos implementados mantienen ámbitos separados; ninguna huella concede certificación oficial.

## Validación y alcance

El runner conserva los 102 comandos de R25.2 y añade cuatro: pools, evidencia de mappings, interfaz R26 y accesibilidad de actualizaciones. Junto a sintaxis y conservación del HTML, son **108/108 grupos aprobados**, observados en el resumen remoto vinculado al commit, ejecución, build y SHA-256. No se descargó el informe remoto completo ni se recomputó su hash anunciado. Las puertas de los tres motores, compatibilidad estricta y publicación se mantienen.

Las comprobaciones focales y el CI completo tienen registros separados en el [índice de evidencia](../evidence/README.md). Las pruebas HTTP con navegador automatizado no demuestran actualización desde origen de archivo local ni uso de tecnologías de asistencia o dispositivos físicos. La prueba específica de entrega por archivo local pasó en CI; ese resultado no demuestra actualización de fuentes remotas desde cualquier origen de archivo.

## Avance y pendientes

Se conservan **27 de 32 criterios operativos**, con C27–C31 pendientes. Ese cociente sin ponderar es 84,375 %; no mide cobertura de todo el juego ni esfuerzo restante. La estimación global anterior permanece orientativamente en **alrededor del 80 % (75–85 %)**, sin inventar un aumento preciso a partir del número de tests.

Las 40 relaciones nuevas son evidencia secundaria de renombres de scripts, no decisiones automáticas de identidad. Veinte respaldan propuestas existentes y 21 afectan incidencias estadísticas; no se recuperó ningún valor. El diagnóstico conserva 98 identidades, 51 monstruos con estadísticas desconocidas y 32 propuestas. Los otros 58 IDs no aparecen en los dos mapas examinados, lo que es un resultado acotado a esas fuentes.

Siguen faltando fuentes auténticas de disponibilidad y reglas particulares por formato, evaluación con tecnologías de asistencia y experiencias en dispositivos físicos. [Pendientes detallados R26](ANALISIS_PENDIENTES_REVISION26.md). La puntuación provisional y su importador satisfacen C32 por acuerdo del usuario.

Fuente local: 59/60 grupos en la ejecución paralela original; el informe conserva sus fallos. El grupo restante pasó al repetir sus 39 casos de forma aislada, sin cambios de fuente ni presupuesto. El CI secuencial completo es el resultado de aceptación de los 108 grupos. Sin cambios de fingerprint durante la ejecución local. GUI R26: **44/44 comprobaciones**, más **15/15** de accesibilidad de actualizaciones, sobre el HTML exacto. Estos ámbitos son independientes y no se suman al resultado CI. El CI conserva sus puertas de arranque de Chromium/Firefox/WebKit, compatibilidad estricta y prueba específica de archivo local. La descarga HTTPS del feed coincide con los bytes aceptados.
