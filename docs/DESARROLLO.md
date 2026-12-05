# Desarrollo y entrega · revisión 28.3

El HTML único se genera desde `src`, `manifest.json` y `tools/build.py`. El usuario final no necesita herramientas de desarrollo. Fuente aceptada `ac5f1700848d7ee9d5a6f077d85737bdf54c8b45`, build `68a54b8e81ff9e951183159f37bcfb817f4c186896e68f528901fff2bc2f3879`, SHA-256 `31930d873ac0860040149b897840a080a93d23b93446393b7de60a1b05bd3dbe`, **9.328.672 bytes**, **145 archivos JavaScript** y **32 ejemplos**.

El [CI completo](https://github.com/socramgns/MODERN/actions/runs/47571282375) pasó **119/119 grupos**. Conserva los 113 comandos de R27, sus argumentos y orden, y añade cuatro: 117 comandos, sintaxis y conservación del HTML. El workflow principal, el publicador y sus pruebas conservan sus bytes revisados. La publicación separada recibe escritura después de verificar satisfactoriamente. Se mantienen la imagen oficial fijada, los presupuestos, la desconexión nativa y las puertas estrictas de tres motores y archivo local.

## Contratos y pruebas

`formats.js` valida booleanos, ámbito de ausencia de lista y fechas sin reinterpretar días inválidos. `eventEvidence` distingue declaraciones completas de certificación oficial. `format-editor.js` ofrece una plantilla y preserva el estado al rechazar contexto. Las sesiones antiguas se recuperan con sus pendientes; las restricciones conocidas siguen aplicándose.

La identidad añade la semántica `noGeneralList:true` únicamente al contexto Speed Duel válido y conserva la serialización ordinaria. Instalaciones nuevas rechazan identidades antiguas incompatibles. Restore, rollback e importación de backups pueden recuperar la identidad legada exacta después de comprobar el hash completo; los recibos registran la recuperación, no conservan frescura y no certifican procedencia. Los cambios de bandera se publican en ambos sentidos y mantienen CAS. [Plan implementado y evidencia](../evidence/revision28/remaining/snapshot-identity-plan.md).

El contraste TCG fechado exige 256 nombres y límites 156/93/7. La prueba de compilación conserva sus cinco casos anteriores y añade la fila Perfectron limitada a 1 y el rechazo de la tabla anterior contra el documento nuevo. La comparación por nombre conserva sus dos candidatos técnicos sin asignar un passcode oficial. El documento y recibos de octubre permanecen íntegros en `src/data/official/history`. [Revisión de datos](REVISION_DATOS_R28_2.md).

La cancelación se propaga al transporte, a candidatos en memoria y a la validación anterior a la instalación. Las comprobaciones se repiten antes de invocar cada escritura persistente; a partir de esa invocación se completa y publica el resultado durable, sin una restauración ficticia. El coordinador conserva la propuesta previa al cancelar una nueva antes del commit y descarta los bytes de programa que llegan después de cancelar. Cada consumidor de un trabajo compartido puede cancelar su espera sin abortar al propietario. La prueba de interfaz retiene una petición nativa, pulsa el botón y ofrece una respuesta válida tardía: no debe haber descarga ni cambio de baraja, catálogo o almacenamiento. Son fixtures de transporte, no una prueba de CORS de GitHub real. [Contrato y límites](REVISION_ACTUALIZADOR_R28_3.md).

```bash
python tools/build.py
node tests/snapshot_identity_r28.cjs
node tests/format_snapshot_r28.cjs
node tests/format_event_r28.cjs
python tests/format_context_r28_browser.py
python tests/official_context_build.py
node tests/updates_manager.cjs
node tests/app_updates.cjs
node tests/banlist_updates.cjs
node tests/catalog_runtime_updates.cjs
node tests/catalog_updater.cjs
python tests/release25_browser.py
python tests/run_all.py
python tests/compatibility_browser.py --require-cross-browser
```

`tools/build.py` actualiza `dist` y `updates/app-version.json`; la copia canónica de raíz debe corresponder al mismo HTML. Dos builds de una copia aislada del archivo Git de la fuente aceptada reprodujeron los mismos bytes y manifiesto sin modificar el checkout.

Las pruebas locales del HTML pasaron 18/18 de eventos y persistencia, 31/31 de interfaz, 20/20 de contexto y 18/18 de uso/exportación. El modelo pasó 18/18 de identidad, 23/23 de snapshots y 48/48 de eventos. La revisión independiente verificó 960 identidades ordinarias. Los JSON de las tres suites de modelo se escriben por defecto bajo `tests`, de acuerdo con el uploader; siguen disponibles sus overrides de entorno. Los informes individuales archivados aquí son locales. La aceptación remota procede de su resumen compacto vinculado y las puertas revisadas; los bytes del feed `eaf45d183ef4f55a20889f8e1115ae19eb982e46` se comprobaron mediante otra descarga HTTPS.

## Preparación de compatibilidad

Los intentos R28 previos quedan en el historial con su resultado. Dos ejecuciones completas terminaron en 117/118 y no publicaron. El diagnóstico 47282225736 confirmó fallos de navegación desconectada en Firefox y WebKit. El diagnóstico 47397698696 confirmó después el mensaje de lectura local `The I/O read operation failed.` en WebKit. Esas observaciones no prueban la causa del primer fallo remoto online.

El diagnóstico 47403440531 superó la importación y nueve comprobaciones WebKit; falló durante la recarga con `CATALOGUE_MANIFEST_COUNT_MISMATCH` durante la carga asíncrona del catálogo bajo desconexión emulada. Ese recibo conserva su fallo y no acredita la causa del primer CI.

La preparación actual navega y recarga con GET HTTP locales reales y mantiene bloqueadas las solicitudes externas. Espera catálogo, UI y arranque completos antes de activar la desconexión nativa. Para seleccionar la fixture real mediante el input de archivo habilita temporalmente el transporte y restablece la desconexión antes de buscar jugadas. Conserva las 15 comprobaciones, sus condiciones y presupuestos; la rama de archivo local y las puertas estrictas permanecen. Este arnés acredita análisis y revisión de la sesión desconectados dentro de su alcance; no acredita arranque desconectado ni lectura desconectada de Blob/File en WebKit.

C29, C30 y C31 siguen pendientes. La puntuación permanece provisional por elección del usuario. La aceptación R27 se conserva [byte por byte](../evidence/history/revision27-accepted/archive-manifest.json); R28.3 mantiene el catálogo y el alcance del motor.
