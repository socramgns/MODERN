# Estado del proyecto · revisión 28.3

**R28.3 aceptada en su alcance operativo.** [Descargar HTML sin comprimir](https://github.com/socramgns/MODERN/raw/ac5f1700848d7ee9d5a6f077d85737bdf54c8b45/Analizador_YuGiOh.html?download=1) · [CI remoto](https://github.com/socramgns/MODERN/actions/runs/47571282375). Fuente `ac5f1700848d7ee9d5a6f077d85737bdf54c8b45`, build `68a54b8e81ff9e951183159f37bcfb817f4c186896e68f528901fff2bc2f3879`, SHA-256 `31930d873ac0860040149b897840a080a93d23b93446393b7de60a1b05bd3dbe`, **9.328.672 bytes**. Los 119 grupos y los trabajos de verificación y publicación finalizaron correctamente; se comprobaron por separado los bytes del feed `eaf45d183ef4f55a20889f8e1115ae19eb982e46`.

## Cambios verificados

La aplicación exige booleanos estrictos para `noGeneralList` y `complete`, limita la ausencia de lista a su contexto de eventos Speed Duel y rechaza días inválidos o alias contradictorios. Conserva la precisión mensual y sustituye conjuntamente las fechas al cargar un contexto nuevo.

La plantilla de evento y su revisión requieren formato, identificador, versión, fecha, fuente HTTPS y jurisdicción. Las importaciones inválidas preservan la baraja y el contexto anterior; las sesiones antiguas se recuperan mostrando pendientes. Las restricciones conocidas siguen aplicándose con eventos incompletos. Las declaraciones no certifican procedencia oficial ni actualidad.

La identidad de snapshots incorpora `noGeneralList:true` en Speed Duel. Los cambios en ambas direcciones se instalan, persisten y copian al perfil; las identidades ordinarias conservan sus bytes anteriores. La compatibilidad de cachés y backups legados se permite tras comprobar la integridad completa, con validación estricta para instalaciones nuevas. La recuperación invalida la frescura heredada y conserva los controles de concurrencia y corrupción. [Detalle](REVISION_FORMATOS_R28.md).

La tabla TCG corrige la omisión de Perfectron Hydradrive Dragon, limitada a una copia. El contraste HTTPS del 4 de diciembre de 2026 compara 256 nombres: 156 prohibidos, 93 limitados y 7 semilimitados, con fecha efectiva 19 de octubre. La fila conserva la ambigüedad entre dos IDs técnicos; no se certifica un passcode. Se preserva íntegra la captura de octubre y se corrigen los enlaces de referencia Speed Duel y Time Wizard. [Datos y alcance](REVISION_DATOS_R28_2.md).

La cancelación llega a los transportes y a las comprobaciones anteriores a la escritura persistente. Una respuesta tardía no produce un HTML descargable ni sustituye una propuesta anterior pendiente cuando la nueva instalación se cancela antes de guardarse. Cancelar un consumidor de una consulta compartida conserva el trabajo del propietario. Una escritura que ya comenzó se publica y se informa como un cambio guardado; no se afirma que cancelar la haya deshecho. [Detalle del actualizador](REVISION_ACTUALIZADOR_R28_3.md).

## Verificación

El CI acepta **119/119 grupos**: 117 comandos, conservando exactamente los 113 de R27, más sintaxis y conservación del HTML. Se mantienen las puertas de arranque y compatibilidad estricta de Chromium, Firefox y WebKit y la entrega por archivo local comprobada en Firefox. La aceptación usa el resumen compacto vinculado y las puertas revisadas; no se descargó el informe remoto completo ni se recomputó su hash anunciado.

Las pruebas locales del HTML exacto pasaron **18/18** de eventos y persistencia, **31/31** de interfaz de formatos, **20/20** de contexto y **18/18** de uso y exportación. Las suites de modelo pasaron **23/23** de snapshots, **48/48** de eventos y **18/18** de identidad. Una revisión independiente comparó **960 identidades ordinarias** con el esquema anterior. Dos compilaciones aisladas reprodujeron el HTML. Cada ámbito conserva su evidencia.

## Alcance y pendientes

Se conservan **21.986 registros**, **98 identidades heredadas sin confirmar**, **48 cartas con 144 campos históricos completados** y **tres registros con estadísticas desconocidas**. R28.3 no amplía efectos ni acredita disponibilidad oficial. El motor mantiene seis familias, 56 IDs con 123 asociaciones de acciones específicas y 32 ejemplos; el catálogo completo no equivale a simulación universal.

Permanecen **29/32 criterios verificados**. La estimación global es **aproximadamente 85%, rango orientativo 80–90%**, sin equivalencia con tiempo o esfuerzo restante. C29 necesita fuentes y reglas completas por formato; C30 requiere tecnologías de asistencia reales; C31 requiere equipos físicos. Hay diez políticas y tres proveedores automáticos revisados de restricciones —TCG, OCG y GOAT—. [Pendientes](ANALISIS_PENDIENTES_REVISION28.md).

La puntuación competitiva continúa provisional por elección del usuario y el importador satisface C32. [Análisis global](ANALISIS_GLOBAL_REVISION28.md) · [Índice](../evidence/revision28/index.json) · [R27 original](../evidence/history/revision27-accepted/archive-manifest.json).

Comprobación complementaria: una prueba local de descarga de actualización del programa terminó correctamente y vinculó su destino al HTML R28. [Recibo](../evidence/revision28/local/live-program-download-receipt.json). No sustituye la verificación independiente del feed ni amplía la cobertura de navegadores u orígenes.
