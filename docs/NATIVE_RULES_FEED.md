# Canal real de catálogo, datos y efectos

El canal compatible está en la rama
[`actualizaciones/analizador-yugioh`](https://github.com/socramgns/MODERN/tree/actualizaciones/analizador-yugioh/native-rules).
La referencia inmutable conocida al construir 37.8 es **1007**, commit
`ca66a0dcfe4be651e391f358e6ceea264f0a0eab`, conservada en la
[evidencia de construcción](universal-validation/native-feed-build-reference-378.json).
Identifica el canal compatible conocido; no sustituye los datos y efectos
iniciales incorporados en el HTML ni su recibo.

Después se observó **1009**, commit `23c41b70710b0f9c58aa293cf0856eaffc3f1dd0`.
El HTML 37.8 instaló esos bytes por HTTPS y completó 21 comprobaciones con
proveedor, TLS y core reales: [informe del navegador](universal-validation/378/rules-live-report.json),
[publicación 1009](universal-validation/native-feed-378-publication.json).
Las secuencias identifican paquetes y no avance del proyecto. El core y SDK
siguen siendo los mismos; el productor y el gate de cinco casos del consumidor
no se amplían por las pruebas separadas de declaraciones de carta.

La entrega 37.7 conservó su referencia [1006](universal-validation/native-feed-build-reference-377.json)
y posteriormente instaló [1007](universal-validation/native-feed-1007-publication.json)
con 21 comprobaciones HTTPS sobre su propio hash. Esa evidencia es histórica.

La entrega 37.6 se construyó con [1005](universal-validation/native-feed-build-reference.json)
y después instaló [1006](universal-validation/native-feed-1006-publication.json):
21 comprobaciones con proveedor, TLS y core reales identifican su propio HTML y
los objetos ajenos a las reglas preservados. Esa evidencia permanece histórica.

La entrega anterior 37.5 instaló y verificó 1005 mediante 21 comprobaciones
HTTPS sobre su propio hash. La [publicación 1005](universal-validation/native-feed-1005-publication.json)
conserva sus fuentes y ejecuciones del workflow. Las evidencias históricas de
[1003](universal-validation/native-feed-postbuild-publication.json) y de
[construcción con 1002](universal-validation/native-feed-current-publication.json)
no se reescriben como pruebas del HTML nuevo.

La producción automática está activa en `master`. El
[informe HTTPS de 37.8](universal-validation/378/rules-live-report.json)
identifica por hash el archivo que descarga, instala, analiza, reproduce y restaura;
los informes antiguos no se trasladan a otro archivo por compartir versión.

- El cliente resuelve una vez el commit de la rama y descarga manifiesto y tres
  recursos desde esa revisión inmutable. Comprueba los bytes, datos estructurales,
  identidades, índice y fuentes Lua. No descarga JavaScript ni WASM nuevos.
- Prepara otro motor y un catálogo de interfaz ligado a esos datos. El consumidor
  ejecuta los tres escenarios genéricos originales y dos adicionales OCG, con
  cinco reproducciones mediante motores nuevos antes de activar el paquete.
  El gate OCG cubre robo/LP y el orden de un trigger público frente a otro privado.
  Un fallo Lua con hashes coherentes que escapa al corpus original se rechaza:
  [regresión funcional](../tests/universal_core_format_probe_native.mjs).
- Guarda **catálogo, datos y Lua conjuntamente** mediante una transacción y
  revisión de concurrencia. Activa el conjunto después de guardar e invalida
  búsquedas y vídeos anteriores. Un fallo conserva o recupera el conjunto previo.
- Restaura sin red externa y revierte ambos canales coordinados. Conserva el
  límite de secuencia alcanzado y evita que una pestaña obsoleta sobrescriba otra.
- Los IDs físicos ya existentes se conservan. Las altas técnicas de la base
  primaria usan passcodes exactos y procedencia; un alias alternativo no se
  presenta como carta nueva única. Un nombre similar no crea una identidad.
  Las altas Rush exactas se registran separadamente desde `cards-rush.cdb` con
  identidad, fuente y commit; no se convierten en cartas TCG. El catálogo inicial
  incorpora 2.467 registros utilizables adicionales y excluye tres sin tipo.
  La comprobación Legend exige metadatos Rush y bindings coherentes con el
  catálogo y el recibo de fuente activos; no usa sólo la captura antigua.

El [informe de catálogo 37.8](universal-validation/378/catalogue-browser-report.json)
comprueba un passcode ausente de la captura original de interfaz, su importación
YDK, límites de familia de copias, coste y búsqueda de Melody, reproducción,
actualización, restauración y reparación de coherencia. También incorpora el
passcode Rush 160462005 del paquete real 1001, rechaza su uso TCG y lo mantiene
visible sin resolver tras revertir a un paquete que no lo contiene. La instalación local de
1001 en esa suite utiliza los bytes reales del paquete; la suite HTTPS usa el
proveedor real para el commit y la secuencia declarados en su informe. Ninguna constituye cobertura de todas las cartas.

Para una comprobación manual: **⚙ → Actualización de datos y efectos → Buscar y
aplicar actualización**. La comprobación automática usa el mismo proceso cada
seis horas mientras el HTML está abierto, la opción general y la nativa están
activadas, hay conexión y no se está analizando. Desactivar la opción general
bloquea las solicitudes automáticas nativas; una comprobación manual sigue siendo
posible. El servicio de GitHub puede producir paquetes con el HTML cerrado,
pero el navegador sólo los instala cuando vuelve a ejecutarse en esas condiciones.

El productor sólo modifica `native-rules/`. Los objetos Git del HTML estable y
`app-version.json` se comprobaron sin cambios en 1002, 1003 y 1005; se cotejaron
todos los objetos del canal ajenos a `native-rules/`. El HTML nuevo
se entrega en la rama de desarrollo; no sustituye por ello el programa estable.
El productor desplegado usa el código fijado en
`6eb628b11d342ef36207ba41d308109203141574` y mantiene sus tres escenarios genéricos
más cuatro de perspectiva. Los dos casos OCG nuevos pertenecen al consumidor;
no se atribuyen al workflow remoto. Traditional, Speed/Rush y las políticas
observables no añaden por sí solos nuevos gates al productor o al consumidor.
Sus pruebas funcionales acreditan los escenarios declarados de esta entrega,
no todas las actualizaciones futuras. Cambiar el core o SDK requiere otro HTML;
los paquetes de este canal son compatibles con el núcleo incorporado.

El texto fuente de CardScripts y sus avisos AGPL se incluyen en el canal. El HTML
incluye las fuentes correspondientes y avisos originales del core y scripts.
La procedencia de BabelCDB permanece documentada; no se infiere una certificación
oficial de legalidad o pool ni se cambia la licencia global de la aplicación.

La comprobación HTTPS mantiene TLS y no sustituye respuestas del proveedor. Las
pruebas mediante HTTP local no acreditan dispositivos físicos, lectores de
pantalla ni apertura `file://`, bloqueada por el navegador gestionado. El
[objetivo universal](OBJETIVO_UNIVERSAL.md) continúa parcialmente abierto y la
puntuación competitiva sigue provisional.
