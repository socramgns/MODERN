# Desarrollo y entrega · revisión 28

R28 añade `node tests/format_snapshot_r28.cjs`, `node tests/format_event_r28.cjs` y `python tests/format_context_r28_browser.py`. Conserva los 113 comandos de R27, sus argumentos y orden; exige 118 grupos contando sintaxis y conservación del HTML. [Contratos y límites](REVISION_FORMATOS_R28.md). Los bytes y la aceptación documentados a continuación pertenecen a R27; no se atribuyen a R28.

## Referencia de la entrega aceptada R27

El HTML único se genera desde `src`, `manifest.json` y `tools/build.py`. El usuario final no necesita herramientas de desarrollo. Build `32bf641f5ecfc91f1fcbec6d1be6e31f1cf849f6bc2c90f1978d3d6acafd4c12`; SHA-256 `5824aebacec17c8f4cc3fa3d64cf165d5f37564af3435e83047227a5cb0893e5`; **9.311.159 bytes**, **145 archivos JavaScript** y **32 ejemplos**.

El commit aceptado de R27 es `d85d235fd2dd1aa40ba7eb80607492d32311efeb`. [CI remoto](https://github.com/socramgns/MODERN/actions/runs/47178813318): **115/115 grupos** (113 comandos, más sintaxis y conservación del HTML). Se conservaron los 106 comandos de R26, sus argumentos y orden, y se añadieron siete. El resumen compacto observado vincula commit, ejecución, build y SHA-256. Las puertas de arranque de Chromium, Firefox y WebKit, compatibilidad estricta y publicación terminaron correctamente. No se descargó el informe remoto completo ni se recomputó su hash anunciado. Los bytes del feed se verificaron mediante una descarga HTTPS separada.

## Datos y módulos R27

El catálogo conserva **21.986 registros**, con 21.888 cotejados con las fuentes técnicas fijadas y **98 identidades heredadas sin confirmar**: 37 no oficiales, 40 passcodes de prerelease obsoletos y 21 Tokens o registros ajenos a la construcción ordinaria. R27 documenta las 98 identidades y 32 propuestas sin migraciones, selecciones automáticas ni decisiones humanas. Las **48 cartas con 144 campos completados** usan evidencia histórica secundaria por ID y tipo completos; **tres registros conservan estadísticas desconocidas**. La disponibilidad y la identidad oficial no se certifican ni se promueven por disponer de esos valores.

`legacy-identity-decisions.js` documenta las decisiones técnicas sin aplicar correspondencias. `rush-legend-evidence.js` valida la evidencia técnica conservada antes de utilizarla en la construcción Rush. La revisión de estadísticas revalida siete CDB históricas por commit, SHA-256, objeto Git e integridad SQLite antes de compilar. No se ejecutan scripts remotos como reglas.

Las huellas del JSON original y de `JSON.stringify` se declaran y comprueban por separado. El catálogo conserva el valor exacto de un entero grande en la columna `race`, aunque Python y JavaScript escriban su decimal de forma diferente. Las codificaciones se etiquetan `PYTHON_JSON_COMPACT/UTF-8` y `JSON.stringify/UTF-8`; no se modifican cartas ni se equiparan silenciosamente los hashes para satisfacer una comprobación.

## Módulos y contratos de actualización

`YGOUpdateStore` guarda copias actuales y anteriores con hashes en transacciones de IndexedDB. La instalación publica el estado después de guardar. El coordinador comprueba la coincidencia entre el catálogo activo y el durable antes de importar una copia; rechaza una pestaña previamente obsoleta o un cambio durante la validación. El control de revisiones protege las escrituras posteriores a esa lectura. La recuperación conserva los datos actuales de la otra pestaña y no revierte su escritura.

`YGODataCatalog` separa el build del programa, los datos activos y la evidencia histórica. Una copia R26 con estadísticas desconocidas puede restaurarse conservando sus valores; la actualización sólo aplica el overlay revisado cuando coinciden la identidad completa y los valores desconocidos o exactamente aprobados. Los conflictos no se reparan silenciosamente y la compatibilidad no permite eliminar identidades añadidas.

`YGOCatalogUpdater` valida cinco fuentes técnicas BabelCDB mediante el SQLite/SQL.js y WASM incorporados. `YGOBanlistUpdater` admite TCG, OCG y GOAT de LFLists. Los transportes fijan un commit cuando se dispone de él; el transporte raw comprueba por doble lectura la versión por contenido sin inventar un commit. Cambios de texto técnico dejan pendiente la revisión de perfiles afectados. Fecha de consulta, fecha efectiva, precisión mensual, caché y errores permanecen diferenciados.

La base funciona sin conexión. La comprobación automática necesita el HTML abierto, la opción activada y acceso permitido a red y almacenamiento. El TTL es de 24 horas para catálogo y seis horas para listas y versión del HTML; los datos se conservan en IndexedDB con validación, transacciones, control de revisiones y reversión. Se consultan cinco CDB y los nuevos IDs se añaden automáticamente sólo desde `cards.cdb`; nuevas identidades Rush, Skills y no oficiales no se importan solas. Descargar datos no implementa efectos nuevos. La descarga del programa ofrece un HTML comprobado para guardar y abrir; no sobrescribe ni ejecuta automáticamente el archivo nuevo. Las condiciones de persistencia, CORS y acceso de red dependen del navegador y del origen, incluido `file://`.

## Contratos del motor conservados

`priorityMode`, `triggerOrderMode` y `damageStepMode` mantienen sus dependencias. Los adaptadores separan costes y objetivos de activación de las elecciones de resolución; conservan UID, propietario, controlador, destino, historial y límites por jugador. Los disparos de ambos jugadores se recogen antes de cerrar SEGOC y se difieren durante una cadena.

Invocation, Branded Fusion y Metalfoes Fusion eligen materiales al resolver. Lubellion conserva el descarte y uso por nombre; Branded mantiene su restricción distinta de todo el turno. Un efecto de Mágica/Trampa mantiene su tipo y respuestas. Librarian y Cyber Twin registran procedimiento e historial para Reborn; el reemplazo de Chengying no activa cadena ni paga un coste de activación. El robo desconocido tras barajar conserva una resolución pendiente. Las restricciones concretas se mantienen en la [guía histórica de perfiles R24 conservados](USO_REGLAS_REVISION24.md).

El registro conserva seis familias, 56 cartas con 123 asociaciones de acciones específicas y los perfiles genéricos admitidos. El catálogo contiene 21.986 registros; descargar nuevos datos no añade automáticamente procedimientos o efectos al motor.

## Reproducción y comprobaciones

```sh
python3 tools/build.py
cmp Analizador_YuGiOh.html dist/Calculadora_de_Barajas_YuGiOh_Alpha_1263_Corregida.html
python3 tests/historical_stats.py
node tests/runtime_historical_stats.cjs
node tests/identity_decisions.cjs
node tests/rush_legend.cjs
node tests/historical_updater.cjs
node tests/backup_stale_tabs.cjs
python3 tests/catalog_probe.py
python3 tools/audit_unresolved_sources.py --output dist/unresolved-source-audit.json
python3 tests/release27_browser.py
python3 tests/context_browser.py
python3 tests/run_all.py --no-build
python3 tests/compatibility_browser.py --require-cross-browser
```

El runner conserva los 106 comandos de R26 y añade siete: **113 comandos**, más `source_syntax` y `artifact_unchanged_during_tests`, para **115 grupos obligatorios**. Comprueba 144 archivos de aplicación, módulos y scripts y un JavaScript de proveedor: **145 archivos JavaScript**. El fingerprint también incluye los bytes binarios del WASM y las fuentes históricas guardadas.

El workflow y publicador conservan sus bytes revisados. La verificación tiene permiso de lectura; sólo el trabajo separado de publicación recibe escritura y depende de la verificación satisfactoria. Se mantienen los presupuestos, el helper nativo de desconexión y su control HTTP, la imagen oficial de Playwright fijada, los arranques reales de Chromium/Firefox/WebKit y la puerta de compatibilidad estricta. Las pruebas de contexto mantienen fijo el snapshot incorporado; las actualizaciones tienen sus suites de transporte y coordinación.

## Evidencia y pendientes

La GUI final **36/36** y el contexto **20/20** están vinculados al HTML de esta entrega. Los registros de unidades, auditorías y los intentos anteriores se conservan con su propio ámbito; no se atribuyen al build final las 64 suites locales de un build previo ni los 108 grupos aceptados de R26. [Índice y límites de evidencia](../evidence/README.md).

La revisión documentada satisface C27 y C28 en su alcance operativo: **29 de 32 criterios (90,625 %)**, con **C29, C30 y C31 pendientes**. Ese cociente cuenta criterios y no mide esfuerzo, tiempo restante ni cobertura de todo el juego. La estimación global de ingeniería permanece en **aproximadamente 85 %**, con intervalo orientativo **80–90 %**. Es un juicio de madurez del analizador de alcance declarado y no se recalcula a partir del número de pruebas aprobadas.

La puntuación estructural provisional y el importador satisfacen C32 por elección del usuario. Las fuentes completas por formato, tecnologías de asistencia y dispositivos físicos siguen pendientes. [Protocolo manual](PRUEBAS_MANUALES_ACCESIBILIDAD_DISPOSITIVOS_R23.md) · [Pendientes R27](ANALISIS_PENDIENTES_REVISION27.md) · [Actualización y recuperación](ACTUALIZACIONES_REVISION25.md).

R26 conserva [su documentación original](../evidence/history/revision26-accepted/archive-manifest.json), aceptación de 108 grupos y limitaciones de sus propios bytes.
