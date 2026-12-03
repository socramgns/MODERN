# Desarrollo y entrega · revisión 26

El HTML único se genera desde `src`, `manifest.json` y `tools/build.py`. El usuario final no necesita herramientas de desarrollo. Build `900b61991aa2ba6985a8f3aad571313f218ec4645f693b0e40f0c5784789873d`; SHA-256 del HTML `883f835fe40c4ff6b5b3181aedf8447b8bf2580ae5f652e1e227d712554f89c2`; **8.814.707 bytes**, **143 archivos JavaScript** y **32 ejemplos**.

El candidato aceptado de R26 es `d61648bb184eb0b58fa79c14252ff7c4a052fb61`, con [CI remoto](https://github.com/socramgns/MODERN/actions/runs/46215484122) **108/108 grupos**: 106 comandos más sintaxis y conservación del artefacto. El resumen compacto observado vincula commit, ejecución, build y SHA-256. El trabajo de publicación y la descarga HTTPS real del feed tienen evidencias separadas. No se descargó el informe remoto completo ni se recalculó su hash anunciado sobre bytes recuperados.

R26 añade pools declarados con SHA-256, historial durable y recuperación de contextos sellados; un expediente de 40 renombres técnicos de IDs sin transferir estadísticas; y mejoras de teclado, foco y contraste. [Uso de pools](USO_POOLS_REVISION26.md) · [Revisión de identidades](REVISION_IDENTIDADES_R26.md).

## Módulos y contratos de actualización

R25 conserva los perfiles y 32 ejemplos de R24 y añade seis componentes: `update-store.js`, las extensiones de `catalog.js`, `catalog-updater.js`, `banlist-updater.js`, `app-updater.js` y `updates.js`. SQLite/SQL.js y su WASM se incluyen en el HTML con sus licencias; el analizador no necesita un parser externo de CDN para actualizar el catálogo.

`YGOUpdateStore` guarda snapshots actuales y anteriores con hashes en transacciones de IndexedDB. La instalación publica el nuevo estado después de guardar; una escritura fallida conserva el estado anterior. La importación de una copia comprueba su integridad y los payloads internos antes del commit conjunto. La reversión utiliza la copia anterior validada.

`YGODataCatalog` separa el fingerprint del HTML de la versión y hash de los datos activos. Recompone índices, aliases y metadatos antes de notificar el cambio. Conserva las identidades físicas y cantidades de las barajas; los cálculos, escenarios y resultados incompatibles se invalidan antes de seguir mostrándose bajo otro contexto. Cambios de texto técnico desactivan los perfiles de reglas afectados hasta que se revisen.

`YGOCatalogUpdater` lee cinco archivos técnicos BabelCDB, valida sus bytes SQLite y procedencia y prepara candidatos. `YGOBanlistUpdater` admite los archivos revisados TCG, OCG y GOAT de LFLists. Los transportes fijan un commit cuando la API lo permite; la alternativa raw comprueba por doble lectura los archivos y conserva su versión por contenido, sin inventar un commit. Los textos remotos y scripts de referencia son datos y no se ejecutan como reglas.

`YGOFormats` conserva los snapshots, proveedores y comprobaciones de construcción; fecha de consulta, fecha efectiva, precisión mensual, caché, ausencia de conexión y fallos se informan por separado. Una consulta reciente no certifica una lista oficial vigente. Las listas mensuales no inventan un día efectivo y GOAT mantiene su lista blanca. Los formatos sin proveedor revisado y la disponibilidad de sus pools siguen pendientes.

`YGOUpdates` coordina la comprobación, instalación, programación con TTL y reintentos, respaldo y recuperación. Evita trabajos superpuestos y respeta los análisis en curso. Las versiones nuevas de datos no implementan automáticamente los efectos de cartas nuevas.

La base y el motor funcionan con los datos incorporados sin conexión. La comprobación automática solo puede ejecutarse mientras el HTML está abierto, con la opción activada y conexión disponible; no hay un proceso que siga actualizando el archivo cuando está cerrado. Los datos descargados se guardan en el almacenamiento del navegador y se restauran antes de hidratar las sesiones. La persistencia, el acceso a red y CORS dependen del navegador y del origen, incluido `file://`. Si no hay almacenamiento durable o una fuente falla, la aplicación conserva la base o la última copia válida y muestra el estado pendiente. Las comprobaciones GUI mediante un origen HTTPS controlado no demuestran actualización desde todos los orígenes `file://`; la apertura local del HTML corresponde a su comando CI específico.

«Descargar nuevo HTML verificado» comprueba el manifiesto conocido, el tamaño, SHA-256, revisión y build del archivo, y ofrece un archivo para guardar. El usuario debe guardar y abrir ese nuevo HTML. No se sobrescribe silenciosamente el archivo actual, no se instala automáticamente y no se ejecuta el HTML descargado durante su comprobación.

## Contratos del motor conservados

`priorityMode`, `triggerOrderMode` y `damageStepMode` mantienen sus dependencias. Los adaptadores separan costes y objetivos de activación de las elecciones de resolución; conservan UID, propietario, controlador, destino, historial y límites por jugador. Los disparos de ambos jugadores se recogen antes de cerrar SEGOC y se difieren durante una cadena.

Invocation, Branded Fusion y Metalfoes Fusion eligen materiales al resolver. Lubellion conserva el descarte y uso por nombre; Branded mantiene su restricción distinta de todo el turno. Un efecto de Mágica/Trampa mantiene su tipo y respuestas. Librarian y Cyber Twin registran procedimiento e historial para Reborn; el reemplazo de Chengying no activa cadena ni paga un coste de activación. El robo desconocido tras barajar conserva una resolución pendiente. Las restricciones concretas se mantienen en la [guía histórica de perfiles R24 conservados](USO_REGLAS_REVISION24.md).

## Reproducción y comprobaciones

```sh
python3 tools/build.py
cmp Analizador_YuGiOh.html dist/Calculadora_de_Barajas_YuGiOh_Alpha_1263_Corregida.html
node tests/format_pools.cjs
node tests/legacy_mapping_evidence.cjs
python3 tests/format_pools_browser.py
python3 tests/accessibility_updates_r26.py
node tests/catalog_runtime_updates.cjs
node tests/catalog_updater.cjs
node tests/banlist_updates.cjs
node tests/app_updates.cjs
node tests/update_context_coherence.cjs
node tests/runtime_rule_context.cjs
node tests/updates_manager.cjs
python3 tests/publish_update_feed.py
python3 tests/release25_browser.py
python3 tests/run_all.py --no-build
python3 tests/compatibility_browser.py --require-cross-browser
```

El runner conserva los 102 comandos de R25.2 y añade cuatro: **106 comandos**, más `source_syntax` y `artifact_unchanged_during_tests`: **108 grupos**. La sintaxis comprende 142 archivos de aplicación, módulos y scripts y un archivo JavaScript de proveedor: **143 archivos JavaScript**. El fingerprint del build también incluye los bytes binarios del WASM. No se omiten fallos para convertir una ejecución en éxito.

El workflow mantiene la imagen oficial fijada de Playwright, el helper nativo de desconexión, su control HTTP real y las comprobaciones de workspace y preparación. La puerta estricta requiere al menos dos motores ejecutados y éxito en todos los ejecutados. Otro paso obligatorio comprueba arranques reales de Chromium, Firefox y WebKit con sus versiones. Estas afirmaciones combinan los comandos versionados y sus estados CI observados; no implican recuperar cada informe individual de navegador.

La publicación usa un trabajo separado, dependiente de verificación satisfactoria, con permiso de escritura limitado a ese trabajo y el feed conocido `actualizaciones/analizador-yugioh`. Su prueba sintética local no sustituye el trabajo remoto ni la descarga HTTPS real posterior del manifiesto y HTML publicados.

[Verificación adicional de fuentes reales y recuperación](ACTUALIZACIONES_REVISION25.md)

## Evidencia de esta entrega

La GUI R26 pasó **44/44**, las actualizaciones **27/27** y la accesibilidad del panel **15/15**, sobre el HTML exacto. Las tres regresiones anteriores de interfaz y accesibilidad sumaron 85 comprobaciones satisfactorias. La ejecución local paralela conservó **59/60 grupos Node**; el grupo restante pasó sus **39/39 casos aisladamente**, con idénticos archivos y sin cambiar límites. El CI completo posterior aprobó los 108 grupos. Son ámbitos independientes y no se suman como una única batería. Los transportes controlados no acreditan fuentes oficiales, tecnologías de asistencia ni dispositivos físicos.

La puntuación permanece estructural y provisional por decisión del usuario; el importador de resultados reales satisface C32 sin exigir calibración competitiva externa. C27–C31 siguen pendientes: 98 identidades heredadas, estadísticas de 51 monstruos y 32 propuestas; fuentes de disponibilidad y reglas de formato; evaluación con tecnologías de asistencia y dispositivos físicos. Los 27/32 criterios cerrados equivalen al 84,375 % de ese listado operativo, no a un porcentaje global del producto, esfuerzo o tiempo restante.

La auditoría actual de ingeniería sitúa el avance global alrededor del **80 %**, con intervalo orientativo **75–85 %**, para el analizador autoactualizable de alcance declarado. Es una estimación subjetiva con pesos y grados de madurez explícitos; no mide cobertura de todo el juego ni porcentaje de tiempo o esfuerzo restante. Es independiente de los 27/32 criterios operativos y no se recalcula automáticamente cuando una ejecución CI pasa.

El [índice de evidencia](../evidence/README.md) vincula los registros exactos. La [documentación aceptada R24](../evidence/history/revision24-accepted/docs/DESARROLLO.md) conserva sus bytes, 95 grupos y limitaciones originales. Las pruebas de R24 y los intentos de integración anteriores no se atribuyen al HTML R26.
