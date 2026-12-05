# Análisis global del proyecto · revisión 28.3

El analizador está aproximadamente al **85% de madurez global**, con rango orientativo **80–90%**. Es una estimación de ingeniería del alcance declarado; no mide exactamente horas, trabajo restante o cobertura de todo Yu-Gi-Oh. Se mantienen **29 de 32 criterios operativos verificados (90,625%)**. Ese cociente se presenta por separado del porcentaje global. R28.3 avanza en C29 y corrige persistencia y cancelación de actualizaciones, sin cerrar criterios nuevos.

## Entrega verificada

R28.3 corresponde a la fuente `ac5f1700848d7ee9d5a6f077d85737bdf54c8b45`, build `68a54b8e81ff9e951183159f37bcfb817f4c186896e68f528901fff2bc2f3879` y HTML SHA-256 `31930d873ac0860040149b897840a080a93d23b93446393b7de60a1b05bd3dbe`, de **9.328.672 bytes**. [Descargar el HTML único sin comprimir](https://github.com/socramgns/MODERN/raw/ac5f1700848d7ee9d5a6f077d85737bdf54c8b45/Analizador_YuGiOh.html?download=1). La aplicación puede utilizarse sin CLI, backend o instalación.

El [CI completo](https://github.com/socramgns/MODERN/actions/runs/47571282375) pasó **119/119 grupos**: 117 comandos, conservando exactamente los 113 de R27, más sintaxis y conservación del HTML. Las puertas revisadas de Chromium, Firefox, WebKit, compatibilidad estricta, archivo local Firefox y publicación finalizaron correctamente. La aceptación remota usa el resumen compacto vinculado a fuente, ejecución, build y SHA; no se descargó el informe completo ni se recomputó su hash anunciado. Una descarga HTTPS separada comprobó el manifiesto y los bytes del feed `eaf45d183ef4f55a20889f8e1115ae19eb982e46` frente a la fuente y el HTML local.

Las pruebas locales sobre estos bytes pasaron 18/18 de eventos y persistencia, 31/31 de interfaz de formatos, 20/20 de contexto y 18/18 de uso y exportación. Las suites de modelo pasaron 18/18 de identidad, 23/23 de snapshots y 48/48 de eventos. Una revisión independiente verificó 960 serializaciones ordinarias. Dos builds aislados de la fuente aceptada reprodujeron el HTML y el manifiesto. Cada ámbito conserva su evidencia y no se suma como un único porcentaje de cobertura.

## Qué aporta R28.3

La validación de listas exige booleanos estrictos, limita la declaración sin lista general al ámbito de eventos Speed Duel y rechaza fechas inválidas o contradictorias sin inventar días para fechas mensuales.

Speed Duel dispone de plantilla de evento y revisión de formato, identificador, versión, fecha efectiva, fuente HTTPS, jurisdicción y exigencia de lista. Las restricciones conocidas siguen aplicándose aunque el evento esté incompleto. Las nuevas importaciones incompletas se rechazan preservando cartas y contexto; las sesiones anteriores se recuperan mostrando pendientes. El diagnóstico separa evento, lista y disponibilidad. Esas declaraciones requieren autenticación adicional de procedencia oficial y vigencia.

La identidad de snapshots incorpora `noGeneralList:true`, instala y publica los cambios de bandera en ambos sentidos y conserva los bytes ordinarios. Restore, rollback y backups recuperan identidades legadas exactas sólo después de comprobar la integridad completa, invalidan su frescura heredada y mantienen la validación estricta, CAS y rechazo de corrupción. Tres comprobaciones nativas verifican persistencia, reversión y recarga. [Plan implementado](../evidence/revision28/remaining/snapshot-identity-plan.md).

La versión 28.3 distingue los bytes nuevos de las vistas previas 28, 28.1 y 28.2; la comprobación del programa puede ofrecer la actualización a las versiones anteriores. La puntuación sigue **estructural y provisional** por elección del usuario, con el importador preparado.

La tabla TCG corrige una omisión: Perfectron Hydradrive Dragon pasa a estar limitada a una copia. El contraste HTTPS del 4 de diciembre de 2026 compara 256 nombres (156/93/7), con la misma fecha efectiva del 19 de octubre. La captura anterior se conserva; dos IDs técnicos ambiguos continúan pendientes y no se añade un passcode oficial. Los enlaces públicos de Speed Duel y Time Wizard se actualizan a las referencias recuperadas del sitio oficial. [Detalle de datos y límites](REVISION_DATOS_R28_2.md).

El botón de cancelación llega a los transportes y a las validaciones anteriores a la escritura persistente. Una respuesta tardía no genera una descarga del programa, los candidatos guardados en memoria respetan la señal y se conserva una propuesta previa al cancelar una nueva antes de guardarse. Cancelar a un consumidor no aborta al propietario de una consulta compartida. Una escritura que ya comenzó se completa y se informa como un cambio guardado; cancelar no equivale a deshacer todo el historial. Las regresiones usan módulos reales y una comprobación de interfaz con transporte controlado. [Contrato del actualizador](REVISION_ACTUALIZADOR_R28_3.md).

## Alcance real del motor y los datos

El catálogo base conserva **21.986 registros**, **98 identidades heredadas sin confirmar**, **48 cartas con 144 campos históricos completados** y **tres registros con estadísticas desconocidas**. Esta revisión no amplía efectos ni resuelve esas identidades de cartas. El motor mantiene seis familias, 56 IDs con 123 asociaciones de acciones específicas y 32 ejemplos. Tener una carta en el catálogo requiere evidencia adicional para afirmar que todos sus efectos estén implementados.

## Qué falta para revisar el cierre operativo

La [matriz de formatos](../evidence/revision28/remaining/formats-matrix.md) registra **diez políticas y tres proveedores automáticos revisados** de restricciones. C29 necesita fuentes fechadas y reglas completas de los ámbitos anunciados: pools regionales, históricos y digitales, Skills, desbloqueos, eventos y Legend aplicables. Un enlace, fecha de consulta reciente o hash correcto requiere evidencia adicional de disponibilidad o vigencia oficial. TCG Traditional carece de proveedor propio que garantice recibir automáticamente cada actualización TCG.

C30 requiere operar el flujo completo con tecnologías de asistencia reales; C31 requiere evidencia en dispositivos físicos. El [protocolo manual](PRUEBAS_MANUALES_ACCESIBILIDAD_DISPOSITIVOS_R23.md) prepara el registro de versiones, tareas, resultados y fallos.

Cerrar C29–C31 permitiría revisar los 32 criterios operativos. La cobertura universal de efectos y una puntuación competitiva calibrada amplían el alcance actual. No hay base suficiente para una fecha exacta de finalización ni para convertir el porcentaje estimado restante en un plazo. [Pendientes](ANALISIS_PENDIENTES_REVISION28.md) · [Índice](../evidence/revision28/index.json) · [R27 original](../evidence/history/revision27-accepted/archive-manifest.json).

## Historial de validación conservado

Las dos primeras ejecuciones completas R28 obtuvieron 117/118 y omitieron publicación. El log detallado del primer fallo de compatibilidad devolvió HTTP 403; su causa específica quedó sin confirmar. Los diagnósticos posteriores identificaron navegación desconectada prematura en Firefox/WebKit, un error de lectura de archivo en WebKit y un fallo del catálogo durante la recarga bajo desconexión emulada. El arnés conserva las 15 comprobaciones y mantiene las puertas estrictas. Espera a que el catálogo y el arranque estén completos antes de activar la desconexión nativa; las búsquedas y comprobaciones de sesión se realizan desconectadas. No acredita arranque ni lectura de archivos desconectados en WebKit. La aceptación presente acredita su propia fuente y bytes; los resultados anteriores conservan su estado original.

Comprobación complementaria: una prueba local de descarga de actualización del programa terminó correctamente y vinculó su destino al HTML R28. [Recibo](../evidence/revision28/local/live-program-download-receipt.json). No sustituye la verificación independiente del feed ni amplía la cobertura de navegadores u orígenes.
