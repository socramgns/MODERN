# Evidencia del analizador · revisión 28.3

La fuente aceptada R28.3 es `ac5f1700848d7ee9d5a6f077d85737bdf54c8b45`; build `68a54b8e81ff9e951183159f37bcfb817f4c186896e68f528901fff2bc2f3879`, HTML SHA-256 `31930d873ac0860040149b897840a080a93d23b93446393b7de60a1b05bd3dbe`, **9.328.672 bytes**. [CI](https://github.com/socramgns/MODERN/actions/runs/47571282375): **119/119 grupos**, verificación y publicación correctas. [Aceptación](release-acceptance.json) · [Evidencia remota](remote-acceptance.json) · [Índice](revision28/index.json).

El resumen compacto observado vincula fuente, ejecución, build, SHA y 119 grupos sin fallos. Las puertas revisadas incluyen arranque real de Chromium/Firefox/WebKit, compatibilidad estricta, archivo local Firefox y publicación separada. No se descargó el informe remoto completo ni se recomputó su hash anunciado. El [recibo del feed](revision28/published-feed/receipt.json) corresponde a una descarga HTTPS separada del manifiesto y HTML fijados a `eaf45d183ef4f55a20889f8e1115ae19eb982e46`; los bytes coinciden con la fuente Git y el `dist` local.

## Contraste TCG fechado

La [revisión de datos](../docs/REVISION_DATOS_R28_2.md) conserva la comparación HTTPS del 4 de diciembre de 2026 con 256 nombres restringidos (156/93/7), incluida Perfectron Hydradrive Dragon limitada a una copia. El build vuelve a verificar sus bytes y equivalencia; esa lectura local no autentica de nuevo el origen. La [captura histórica de octubre](../src/data/official/history/tcg-2026-10-19-reviewed-2026-10-26/index.json) permanece íntegra. No se certifican passcodes, vigencia actual, disponibilidad ni reglas completas.

## Pruebas locales y revisión independiente

El índice conserva identidad 18/18, snapshots 23/23, eventos 48/48, eventos y persistencia en navegador 18/18, interfaz de formatos 31/31, contexto 20/20 y uso/exportación 18/18. Los resultados de navegador están vinculados al build y SHA R28.3. La [revisión independiente](revision28/local/snapshot-identity-independent-review.json) verificó 960 identidades ordinarias y comprobó cambios de bandera, validación y recibos. Los casos de modelo usan datos sintéticos; las pruebas nativas de persistencia usan el HTML exacto e IndexedDB real.

Los JSON individuales de `revision28/local` proceden de ejecución local. Los grupos remotos se acreditan por el resumen vinculado del runner y las puertas revisadas. Las tres suites nuevas de modelo escriben por defecto bajo `tests`, dentro del ámbito del uploader; los informes locales no se presentan como JSON individuales descargados del CI.

La [compilación reproducible](revision28/local/reproducible-build.json) ejecutó dos builds en una copia aislada de la fuente aceptada y obtuvo exactamente el HTML y manifiesto, sin escribir en el checkout. El [manifiesto R28.3](revision28/local/build-manifest.json) corresponde a esta entrega. Los archivos históricos de raíz `build-manifest.json` y `reproducible-build.json` conservan sus versiones originales.

La [matriz de formatos](revision28/remaining/formats-matrix.md) registra diez políticas y tres proveedores automáticos revisados, con hashes de las fuentes leídas. El [plan de identidad implementado](revision28/remaining/snapshot-identity-plan.md) documenta la corrección de `noGeneralList`, la compatibilidad tras verificación de integridad y sus límites. La recuperación de metadatos no migra IDs de cartas ni certifica disponibilidad oficial.

Las regresiones de cancelación conservan los fallos anteriores como contrapruebas y comprueban respuestas tardías, validación, candidatos en caché, consultas compartidas y la frontera de escritura persistente. El CI ejecuta esas suites y la comprobación de interfaz que pulsa «Cancelar» durante la descarga del HTML. Los suplementos locales sólo se aceptan si sus hashes y los bytes del informe corresponden a esta fuente; la prueba de interfaz usa transporte controlado y no acredita CORS real ni un dispositivo físico. [Contrato del actualizador](../docs/REVISION_ACTUALIZADOR_R28_3.md).

Se conservan **29/32 criterios** y **C29, C30 y C31 pendientes**. Ese cociente no mide esfuerzo ni cobertura universal; la estimación global permanece en aproximadamente 85%, rango orientativo 80–90%. La puntuación estructural provisional y el importador satisfacen C32 por elección del usuario.

Los siete documentos y recibos comunes de la entrega R27 se conservan exactamente [en su manifiesto histórico](history/revision27-accepted/archive-manifest.json). La carpeta `revision27` conserva CI 115/115 y GUI 36/36 ligados a sus propios bytes. Las vistas previas R28, sus intentos fallidos/cancelados y diagnósticos mantienen sus recibos originales bajo `revision28/history`; las pruebas del build previo no acreditan los bytes nuevos R28.3.

Comprobación complementaria: una prueba local de descarga de actualización del programa terminó correctamente y vinculó su destino al HTML R28. [Recibo](revision28/local/live-program-download-receipt.json). No sustituye la verificación independiente del feed ni amplía la cobertura de navegadores u orígenes.
