# Estado del motor general

La base aceptada sigue siendo R37. La rama `desarrollo/analizador-universal`
añade un motor nativo dentro de un único HTML de desarrollo. Ese archivo conserva
la disposición Alpha1285 y no sustituye por sí mismo la publicación estable.
El canal compatible de datos y Lua está publicado y su productor automático ya
se ejecutó en GitHub. Se conservan las fuentes y avisos originales, sin cambiar
la licencia global de la aplicación.

El cierre del **proyecto completo** se controla en
[OBJETIVO_UNIVERSAL.md](OBJETIVO_UNIVERSAL.md). Los avances de una revisión, el
número de scripts o una suite aprobada no sustituyen esa aceptación global.
La puntuación competitiva permanece **provisional**, conforme a la decisión del
usuario; no se exige un nuevo conjunto de resultados de torneo para continuar.

## Archivo identificado y alcance de las pruebas

El HTML construido en esta tanda tiene SHA-256
`a788a9ed28dffbf047d065f97a7b4de87f872bc978c2fe3e7efc9e4bbed784eb`
y build `28034500ac9727a10fa5e953f10e03e7ed578f70fc93497f73a00e83bd22e117`.
Se completaron seis suites de navegador con 108 comprobaciones aprobadas sobre
estos mismos bytes. Cada informe de navegador sólo acredita el
archivo de su campo `htmlSha256`; las pruebas de los archivos anteriores
`a9db5092…` y `3e9fca50…` no se atribuyen al nuevo por compartir módulos.

Las pruebas de módulos y las ejecuciones nativas independientes acreditan sus
escenarios declarados. Las pruebas de navegador comprueban además la integración
del HTML exacto, los controles reales y los reproductores. Las respuestas HTTP
simuladas se distinguen de la prueba HTTPS del proveedor real.

| Informe sobre este HTML | Comprobaciones | Alcance |
| --- | --- | --- |
| [Integración y disposición](universal-validation/html-browser-report.json) | 13 | Geometría Alpha1285 a 1366/390 píxeles, importación, motor, vídeos, funciones anteriores y descarga de fuentes. |
| [Catálogo coordinado](universal-validation/catalogue-browser-report.json) | 16 | ID físico alternativo, costes y dos búsquedas de Melody, instalación de bytes reales 1001, restauración, reparación y reversión. |
| [Botón CALCULAR](universal-validation/main-entry-browser-report.json) | 14 | Importador y botón reales, una mano muestreada o declarada, preservación de baraja y posiciones, rechazo de declaraciones incompletas. |
| [Perspectiva, rival y horizonte](universal-validation/turn-browser-report.json) | 24 | Robo real al comenzar segundo, rival declarado, avisos de respuesta, dos turnos propios y vídeos completos. |
| [Fallos de actualización](universal-validation/rules-browser-report.json) | 20 | Motor e IndexedDB reales con respuestas HTTP artificiales explícitas; integridad, efecto incorrecto, pestaña obsoleta y recuperación. |
| [Canal HTTPS real](universal-validation/rules-live-report.json) | 21 | Instalación 1003, análisis y vídeos con esas reglas, restauración sin red y respeto de la opción general automática. |

También se comprobaron [13 suites de módulos y modelos](universal-validation/integration-unit-report.json),
[ocho escenarios nativos de horizonte y barajas declaradas](universal-validation/horizon-native-report.json),
[cinco comprobaciones de búsqueda nativa](universal-validation/search-native-report.json)
y [18 del oráculo limitado](universal-validation/recommendation-oracle-native-report.json).
Estos últimos informes acreditan el código y los escenarios indicados; no son
108 pruebas adicionales del HTML ni una certificación universal. No se utilizaron
dispositivos físicos o lectores de pantalla, y la apertura directa sigue pendiente.

## Avance implementado y comprobaciones disponibles

- Motor WASM API 11.0, SDK corregido y efectos Lua fijados por commit. La captura
  incorporada contiene 24.575 registros con procedencia, de los que 24.563 tienen
  datos estructurales utilizables; 12 se excluyen por carecer de tipo. Incorpora
  23.060 archivos Lua. Estas cifras no miden efectos verificados.
- Ejecución nativa comprobada para robo y recuperación de LP de Upstart Goblin,
  materiales Xyz de Utopia, ordenaciones de Fruits of Kozaky's Studies y coste y
  negación de Ash Blossom. La falta de scripts y las trazas alteradas se rechazan.
- CALCULAR se integra con el motor general TCG usando el botón existente. Cuando
  la mano está vacía, reutiliza el muestreador físico con semilla para declarar
  cinco cartas y el orden restante; conserva una mano y un orden ya completos.
  Rechaza declaraciones parciales o incompletas y protege cancelaciones, doble
  clic y cambios de contexto. No cambia nombre, fecha, arquetipo, nodos ni
  posiciones. Los otros formatos conservan su ruta existente. Véanse la
  [integración](../src/app/universal-deck-entry.js), sus
  [pruebas de modelo](../tests/universal_deck_entry.cjs) y el
  [flujo real en navegador](../tests/universal_deck_entry_browser.py).
- Búsqueda acotada por historial completo de respuestas, con reparto del
  presupuesto entre acciones iniciales y prioridad para completar procedimientos
  nativos de coste, selección y resolución. Los pases de fases rivales intermedias
  comparten esa prioridad para no quedar detrás de todas las selecciones hermanas.
  Se vuelve a ejecutar cada línea
  presentada; las consultas de campo no fusionan estados internos con posibles
  diferencias de uso, historia o restricciones.
- Agrupación de variantes de colocación al presentar resultados. Sólo se agrupa
  la presentación del resultado observado; la posición, las columnas y las
  continuaciones futuras pueden importar. No se declara equivalencia de estados.
  Se muestran como máximo cinco resultados distintos y no se inventan los que
  falten. Pasar, robar y descartar por el límite de mano no inicia una jugada.
  Una búsqueda sin resultados conserva su incertidumbre.
- Comparación con una enumeración nativa independiente en un dominio pequeño de
  monstruos normales: 18 comprobaciones de resultados y puntuación. Dos cartas
  producen cuatro resultados de invocar/colocar, una produce dos y la mano vacía
  no produce una jugada artificial. El dominio excluye barajados repetibles y no
  constituye una prueba de optimalidad general. Véase el
  [oráculo limitado](../tests/universal_recommendation_oracle_native.mjs).
- Inicio primero o segundo. Al empezar segundo se graba el primer turno rival
  bajo una política explícita de pase y el core roba la sexta carta de la
  secuencia física declarada. Campo, LP y métricas siguen la perspectiva elegida.
- Horizonte configurable de uno a tres turnos propios. Se cuentan los mensajes
  nativos de inicio de turno por jugador, incluidos saltos o repeticiones, sin
  asumir alternancia para certificar el final. La reproducción comprueba otra
  vez el horizonte y las decisiones intermedias. Las
  [pruebas nativas](../tests/universal_core_horizon_native.mjs) comprueban robos,
  reinicio del uso de invocación normal, mantenimiento de Messenger of Peace,
  recuperación diferida de Gold Sarcophagus y una invocación rival intermedia.
  Incluyen además dos escenarios con barajas completas de 40 cartas: dos turnos
  propios con rival declarado y Melody con coste y búsqueda de dos copias.
  Distinguen la búsqueda acotada de un recorrido nativo declarado y verificado;
  este último no implica que la búsqueda encuentre toda jugada diferida entre
  las cinco presentadas.
- Importación de baraja, mano y orden rivales completos. `explore-declared`
  explora decisiones reales como ramas condicionadas. No es minimax ni garantía
  frente a todas las respuestas; los vídeos avisan si el rival pasa una respuesta
  ofrecida. El turno rival previo al comenzar segundo sigue siendo de pase.
- Reproductores en los contenedores originales Alpha1285, con ejecución nueva
  antes de mostrar cada vídeo e invalidación al cambiar mano, baraja, reglas,
  horizonte o política rival. Los controles secundarios permanecen en el panel
  cerrado; se verifican puntos de geometría de escritorio y móvil emulado.
- Actualización coordinada del catálogo de interfaz, los datos del core y Lua.
  Se prepara y valida todo antes de un commit atómico de ambos canales, con
  revisiones esperadas, activación conjunta y compensación ante fallos. La
  restauración conserva versiones e historial; un catálogo divergente bloquea
  análisis hasta sincronizarse y puede repararse sin red. La proyección conserva
  passcodes, aliases, precisión entera y procedencia. Véanse la
  [proyección](../src/app/native-catalog-projection.js), las
  [transacciones](../tests/native_catalogue_transactions.cjs) y el
  [flujo integral](../tests/universal_catalogue_browser.py).
- La prueba integral incorpora 39 passcodes de impresiones alternativas de la
  base primaria que faltaban en la interfaz: no son 39 cartas nuevas distintas.
  Melody se importa por su passcode alternativo, descarta como coste, busca con
  su efecto nativo y se reproduce. Se conservan los límites de copias por familia
  de alias. La nueva carta Rush de la captura posterior no se convierte en una
  carta TCG por pertenecer a otra base; las identidades históricas o desconocidas
  tampoco se promueven por nombre.
- El consumidor descarga desde un commit fijo y comprueba el paquete completo,
  tres escenarios nativos y tres reproducciones nuevas antes de instalarlo.
  Incluye importación de paquetes, restauración al reabrir y reversión. El límite
  de secuencia alcanzado se conserva y una pestaña obsoleta no puede pisar otra.
  Las comprobaciones automáticas respetan las opciones general y nativa; requieren
  página abierta, conexión y ausencia de análisis. La comprobación manual sigue
  disponible con la opción automática desactivada.

## Canal automático realmente publicado

El workflow de reglas está activado en `master`; el commit de limpieza
`76c63ed1fdf0321403c013b4ddac30b12cbdcefe` conserva sólo el cron regular
`23 */6 * * *`. El productor se obtiene del commit probado e inmutable
`6eb628b11d342ef36207ba41d308109203141574`. La activación cambió únicamente el
workflow, preservando los demás objetos de `master`.

Existe evidencia de estas ejecuciones completadas correctamente:

- [Manual 51885599584](https://github.com/socramgns/MODERN/actions/runs/51885599584).
- [Programada 51926027667](https://github.com/socramgns/MODERN/actions/runs/51926027667).
- [Programada 51954420494](https://github.com/socramgns/MODERN/actions/runs/51954420494).
- [Programada 52015614229](https://github.com/socramgns/MODERN/actions/runs/52015614229),
  ya desde el workflow regular después de retirar la programación de arranque.

La referencia conocida y registrada en el recibo al construir el HTML es **1002**, commit
`eb9974022b5cdee82ea92a86cf1c6c1251ce02b8` del canal
`actualizaciones/analizador-yugioh`: 24.586 registros, 24.574 entradas utilizables,
12 exclusiones y 23.085 archivos Lua. Conserva los objetos de aplicación del
canal compartido. El manifiesto, los bindings, las fuentes, las regresiones
nativas y los metadatos reales de GitHub están en la
[evidencia usada al construir](universal-validation/native-feed-current-publication.json).
Después se verificó la revisión **1003**, commit
`047fb8e0fd5da62bf447aecba235d9d8e76cd515`, con otra revisión real de CardScripts
y el mismo core/SDK. El HTML final la instaló por HTTPS y volvió a analizar y
reproducir jugadas sin reconstruir sus bytes. La
[evidencia posterior](universal-validation/native-feed-postbuild-publication.json)
comprueba todos los objetos del canal ajenos a `native-rules/` sin cambios.
La [secuencia 1001](universal-validation/native-feed-1001-publication.json) se
conserva como evidencia histórica, sin sustituir la identificación del paquete
actual. Estos recuentos tampoco miden cobertura de efectos.

El servidor puede producir paquetes con el HTML cerrado. El cliente necesita
abrirse para recibirlos. GitHub puede retrasar una ejecución programada y no
se promete una hora exacta. Los paquetes deben ser compatibles con el core/SDK
incorporados; sustituir el núcleo requiere construir y entregar otro HTML.

## Trabajo que sigue abierto para el objetivo completo

1. **Historia y rival inicial.** Convertir campos previos e historiales al motor
   general sin inventar invocaciones, usos, restricciones ni efectos pendientes.
   Generar o aceptar un primer turno rival con jugadas acreditadas. El mapeador
   sigue rechazando `setup` y `duelMode`; el campo vacío de práctica y un rival que
   pasa no representan una defensa general.
2. **Evaluación estratégica.** Análisis adversarial con objetivos explícitos,
   política de información oculta y muestras justificadas. Las ramas observadas
   de un rival declarado no prueban una estrategia robusta ante todas sus
   respuestas.
3. **Recomendaciones de la baraja completa.** CALCULAR analiza una mano declarada
   o una muestra reproducible, no la distribución completa de manos de la baraja.
   Ampliar corpus de barajas reales, manos, objetivos y referencias de calidad;
   medir los presupuestos. Recursos, ATK y daño observados no prueban las cinco
   mejores jugadas globales ni tasas de victoria.
4. **Formatos completos.** El motor general acepta TCG moderno. Los otros
   formatos ofrecidos necesitan reglas, pools fechados y procedencia por región
   o plataforma; Skills, desbloqueos, Legend y reglas históricas cuando
   correspondan. Sus rutas existentes no acreditan simulación nativa universal.
5. **Regresiones y mantenimiento.** Ampliar casos de costes, cadenas, restricciones,
   límites por turno, historia y efectos nuevos, incluidos turnos especiales y
   actualizaciones posteriores. Mantener el productor y las fuentes fijadas;
   pasar sus escenarios de control no verifica automáticamente todos los scripts.
6. **Producto y entrega final.** Medir tiempo, memoria y almacenamiento con
   barajas representativas; comprobar apertura local en los navegadores objetivo,
   equipos y teléfonos físicos y lectores de pantalla reales. Completar el
   empaquetado y la publicación estable con fuentes, avisos, procedencia y un
   archivo recuperable identificado. Las pruebas virtuales no sustituyen estos
   controles y una entrega de desarrollo no cierra por sí sola el producto.

El core fijado tiene un fallo en la API de consulta individual de materiales Xyz.
Se conservan sus códigos ordenados consultados desde el anfitrión; no se inventan
propietario, estado ni historia de cada material. El core sí ejecuta la invocación
y sus respuestas; las pruebas de Utopia comprueban su reproducción nativa.

## Comprobación y construcción

Los generadores locales leen capturas fijadas. Construir el HTML no publica el
programa; la producción y publicación del canal son operaciones separadas.

```sh
python tools/build_universal_assets.py --db-dir /workspace/universal-research/babel-b8268f3d --scripts-dir /workspace/universal-research/CardScripts
python tests/universal_assets.py --pack-dir .cache/universal
node tests/universal_core_native.mjs
node tests/universal_core_search_native.mjs
node tests/universal_core_scenario.cjs
node tests/universal_core_perspective_native.mjs
node tests/universal_core_horizon.cjs
node tests/universal_core_horizon_native.mjs
node tests/universal_recommendation_oracle_native.mjs
node tests/native_catalog_projection.cjs
node tests/catalog_atomic_publication.cjs
node tests/native_catalogue_transactions.cjs
node tests/native_automatic_preferences.cjs
node tests/coordinated_catalog_updates.cjs
node tests/universal_deck_entry.cjs
python tools/build_universal_rules_release.py --sequence 2
node tests/universal_rules.cjs
python tools/build_universal_sources.py
python tools/build_universal_html.py --base /workspace/Analizador_YuGiOh_R37.html --source-archive .cache/universal/corresponding-source.tar.gz
python tests/universal_html_browser.py
python tests/universal_catalogue_browser.py
python tests/universal_deck_entry_browser.py
python tests/universal_rules_browser.py
python tests/universal_turn_browser.py
python tests/universal_rules_live.py --commit 047fb8e0fd5da62bf447aecba235d9d8e76cd515 --sequence 1003 --report .cache/universal/rules-live-final-report.json
```

El recibo `.receipt.json` acompaña al HTML y vincula su hash con el SDK, el core,
los paquetes y los módulos fuente. Los informes de navegador de
`.cache/universal/` indican el HTML exacto probado, su modo de acceso y si la red
estaba bloqueada o era una prueba del proveedor real. El informe de reglas con
fixtures distingue las respuestas HTTP locales de las instalaciones reales en
IndexedDB y las ejecuciones WASM. El informe HTTPS real usa el proveedor sin
sustituir respuestas HTTP y debe corresponder al commit y la secuencia indicados.

Chromium gestionado bloqueó `file://`; se prueba mediante HTTP local sin cambiar
su política. Las pruebas de integración bloquean conexiones externas; la prueba
del canal real permite su API y los recursos del commit esperado. La apertura
directa sigue pendiente en un navegador que la permita: `fileModeVerified:false`
no se convierte en una prueba aprobada. Tampoco se declaran dispositivos físicos
o lectores de pantalla probados cuando no se han utilizado.

El recibo actual registra `nativeRulesFeedPublished:true` y ejecución programada
verificada según la evidencia disponible al construirlo. Los recibos antiguos
que registraron `false` conservan su valor histórico; no se reescriben como si el
canal hubiera existido entonces. El cliente consulta el canal real en ejecución.

El 90,625 % histórico significaba 29/32 criterios de una lista limitada de R37;
no es un porcentaje del analizador universal. No se asigna uno nuevo contando
checks, scripts o criterios con pesos iguales. La matriz global describe las
capacidades demostradas y los huecos concretos que impiden declarar terminado el
producto completo.
