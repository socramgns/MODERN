# Canal real de catálogo, datos y efectos

El canal compatible está en la rama
[`actualizaciones/analizador-yugioh`](https://github.com/socramgns/MODERN/tree/actualizaciones/analizador-yugioh/native-rules).
La revisión instalada y verificada con el HTML final es **1003**, commit
`047fb8e0fd5da62bf447aecba235d9d8e76cd515`. La secuencia identifica paquetes;
no representa avance del proyecto. Las publicaciones anteriores 1000 y 1001
permanecen identificadas en sus informes históricos.

La producción automática ya está activa en `master`: se observaron una ejecución
manual y tres programadas exitosas. La
[evidencia comprobada después de construir el HTML](universal-validation/native-feed-postbuild-publication.json)
identifica la revisión 1003 y la ejecución programada desde el workflow regular.
El [recibo usado al construir](universal-validation/native-feed-current-publication.json)
conserva la revisión 1002 conocida entonces; no se reescribe su historia. El
[informe HTTPS del HTML final](universal-validation/rules-live-report.json)
registra la descarga real, instalación, análisis, reproducción y restauración.
Los informes antiguos no se trasladan a un archivo nuevo por compartir versión.

- El cliente resuelve una vez el commit de la rama y descarga manifiesto y tres
  recursos desde esa revisión inmutable. Comprueba los bytes, datos estructurales,
  identidades, índice y fuentes Lua. No descarga JavaScript ni WASM nuevos.
- Prepara otro motor y un catálogo de interfaz ligado a esos datos. Ejecuta tres
  escenarios nativos y los reproduce con otros motores antes de publicar.
- Guarda **catálogo, datos y Lua conjuntamente** mediante una transacción y
  revisión de concurrencia. Activa el conjunto después de guardar e invalida
  búsquedas y vídeos anteriores. Un fallo conserva o recupera el conjunto previo.
- Restaura sin red externa y revierte ambos canales coordinados. Conserva el
  límite de secuencia alcanzado y evita que una pestaña obsoleta sobrescriba otra.
- Los IDs físicos ya existentes se conservan. Las altas técnicas de la base
  primaria usan passcodes exactos y procedencia; un alias alternativo no se
  presenta como carta nueva única. Un nombre similar no crea una identidad.
  Registros de Rush no se incorporan como cartas TCG por compartir descripción.

El [informe de catálogo](universal-validation/catalogue-browser-report.json)
comprueba un passcode ausente de la captura original de interfaz, su importación
YDK, límites de familia de copias, coste y búsqueda de Melody, reproducción,
actualización, restauración y reparación de coherencia. La instalación local de
1001 en esa suite utiliza los bytes reales del paquete; la suite HTTPS usa el
proveedor real 1003. Ninguna constituye cobertura de todas las cartas.

Para una comprobación manual: **⚙ → Actualización de datos y efectos → Buscar y
aplicar actualización**. La comprobación automática usa el mismo proceso cada
seis horas mientras el HTML está abierto, la opción general y la nativa están
activadas, hay conexión y no se está analizando. Desactivar la opción general
bloquea las solicitudes automáticas nativas; una comprobación manual sigue siendo
posible. El servicio de GitHub puede producir paquetes con el HTML cerrado,
pero el navegador sólo los instala cuando vuelve a ejecutarse en esas condiciones.

El productor sólo modifica `native-rules/`. Los objetos Git del HTML estable y
`app-version.json` se comprobaron sin cambios en las revisiones 1002 y 1003; se
cotejaron todos los objetos del canal ajenos a `native-rules/`. El HTML nuevo
se entrega en la rama de desarrollo; no sustituye por ello el programa estable.
El productor desplegado usa el código fijado en
`6eb628b11d342ef36207ba41d308109203141574`. Cambiar el core o SDK requiere otro
HTML; los paquetes de este canal son compatibles con el núcleo incorporado.

El texto fuente de CardScripts y sus avisos AGPL se incluyen en el canal. El HTML
incluye las fuentes correspondientes y avisos originales del core y scripts.
La procedencia de BabelCDB permanece documentada; no se infiere una certificación
oficial de legalidad o pool ni se cambia la licencia global de la aplicación.

La comprobación HTTPS mantiene TLS y no sustituye respuestas del proveedor. Las
pruebas mediante HTTP local no acreditan dispositivos físicos, lectores de
pantalla ni apertura `file://`, bloqueada por el navegador gestionado. El
[objetivo universal](OBJETIVO_UNIVERSAL.md) continúa parcialmente abierto y la
puntuación competitiva sigue provisional.
