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

El HTML de desarrollo 37.6 de esta entrega tiene SHA-256
`92984415249c2d42d780264d02cddb71b3a58dbf65f51aa93dca8c4ecf31dcfb`,
build `9091ab8f9bb4431b2d71d2467ecf21e0ae9d37961600fe49d84f51dbbd878f85`
y 32.250.286 bytes. Once suites de navegador completaron 229 comprobaciones
aprobadas sobre esos mismos bytes. Cada informe sólo acredita el archivo de
su campo `htmlSha256`; los informes anteriores no se transfieren por compartir
módulos o número de versión.

Las pruebas de módulos y las ejecuciones nativas independientes acreditan sus
escenarios declarados. Las pruebas de navegador comprueban además la integración
del HTML exacto, los controles reales y los reproductores. Las respuestas HTTP
simuladas se distinguen de la prueba HTTPS del proveedor real.

Los informes actuales se conservan en `universal-validation/376/`. Los nueve
informes genéricos de 37.5 y su recibo siguen identificando aquella entrega;
no se reescriben como pruebas de estos bytes.

| Informe sobre este HTML | Comprobaciones | Alcance |
| --- | --- | --- |
| [Integración y disposición](universal-validation/376/html-browser-report.json) | 13 | Geometría Alpha1285 a 1366/390 píxeles, importación, core, vídeos, ruta anterior y fuentes. |
| [Catálogo coordinado](universal-validation/376/catalogue-browser-report.json) | 16 | ID físico alternativo, coste y búsqueda de Melody, instalación de bytes reales 1001, restauración y reversión. |
| [Botón CALCULAR](universal-validation/376/main-entry-browser-report.json) | 14 | Importador y botón reales, mano reproducible o declarada, posiciones y rechazo de declaraciones incompletas. |
| [Perspectiva, rival y horizonte](universal-validation/376/turn-browser-report.json) | 24 | Robo al comenzar segundo, rival declarado, avisos de respuestas, dos turnos propios y vídeos. |
| [Fallos de actualización](universal-validation/376/rules-browser-report.json) | 22 | Core e IndexedDB reales con respuestas HTTP artificiales explícitas; integridad, efectos incorrectos, gate OCG, concurrencia y recuperación. |
| [Canal HTTPS real](universal-validation/376/rules-live-report.json) | 21 | Instalación real 1006, análisis, vídeos, restauración sin red y opción general automática. |
| [Varias manos](universal-validation/376/samples-browser-report.json) | 25 | Tandas físicas con CALCULAR, mano visible conservada, vídeos, cancelación, semilla y alternancia con el motor anterior. |
| [Historia y turno rival previo](universal-validation/376/history-browser-report.json) | 26 | Preparación rival real, reconstrucción, importación/exportación, horizonte relativo y rechazo de alteraciones. |
| [OCG moderno](universal-validation/376/ocg-browser-report.json) | 23 | Construcción, flags y pool técnicos OCG, primero/segundo, CALCULAR, vídeos y rechazo previo de formato incompatible. |
| [TCG Traditional](universal-validation/376/traditional-browser-report.json) | 25 | Lista derivada retenida, límites de copias y aliases, robo nativo de Pot of Greed, CALCULAR, binding e importaciones rechazadas sin mutación. |
| [Comparación adversarial](universal-validation/376/adversarial-browser-report.json) | 20 | CALCULAR real, árbol Sparks completo y vídeo de 200 de daño, Ash real y óptimo de pasar, límites desconocidos, router y rechazo de modos incompatibles. |

Las [pruebas fuente de esta tanda](universal-validation/376/integration376-unit-report.json)
reúnen 20 suites de módulos/modelos y once suites nativas con 78 comprobaciones
de escenarios. Incluyen los 16 casos de
modelo y siete escenarios nativos de comparación adversarial, siete de
Traditional y cuatro del corpus de barajas completas. Estos recuentos sólo
acreditan las fuentes y escenarios indicados, no el HTML empaquetado ni una
certificación universal. El recibo de construcción identifica 27 módulos. La
[comprobación de fuentes](universal-validation/376/integration376-html-source-binding.json)
comprobó esos 27 módulos y cuatro artefactos contra el recibo y el HTML exactos;
no sustituye las pruebas de navegador.
La [regresión de interfaz con respuestas controladas](universal-validation/376/ui-fixtures376-report.json)
contiene 11 comprobaciones y se registra por separado; no sustituye una
ejecución del core real.

El archivo incluye las fuentes correspondientes y sus avisos. El archivo de
fuentes incorporado contiene 281 archivos y tiene SHA-256
`c5e5a099d58e9a2b52c5bd277ee75b79e0b074be82938a76b44582f8ce282c85`.
No se utilizaron dispositivos físicos o lectores de pantalla, y la apertura
directa sigue pendiente.

## Avance implementado y comprobaciones disponibles

- Motor WASM API 11.0, SDK corregido y efectos Lua fijados por commit. La captura
  incorporada contiene 24.575 registros con procedencia, de los que 24.563 tienen
  datos estructurales utilizables; 12 se excluyen por carecer de tipo. Incorpora
  23.060 archivos Lua. Estas cifras no miden efectos verificados.
- Ejecución nativa comprobada para robo y recuperación de LP de Upstart Goblin,
  materiales Xyz de Utopia, ordenaciones de Fruits of Kozaky's Studies y coste y
  negación de Ash Blossom. La falta de scripts y las trazas alteradas se rechazan.
- El corpus añade cuatro recorridos físicos de 40+40 cartas desde el inicio,
  con otra reproducción nativa y validación como historia. Spark comparte una
  protección consumible frente a batalla y efecto; dos Dark Holes comprueban
  que no sobrevive dos veces. Spirit responde a la activación nativa en Cementerio
  de White Stone propia sin sacrificarse y no niega la segunda del mismo turno. Melody
  conserva costes, copias alternativas y el límite de invocación de Alternative.
  Son recorridos explícitos del protocolo y no recomendaciones descubiertas por
  búsqueda ni listas de torneo: [corpus](../tests/fixtures/universal-corpus/README.md),
  [ejecución](../tests/universal_core_deck_corpus_native.mjs).
- CALCULAR se integra con TCG Advanced, Traditional y OCG modernos usando el botón
  existente. Cuando la mano está vacía, reutiliza el muestreador físico con semilla para declarar
  cinco cartas y el orden restante; conserva una mano y un orden ya completos.
  Rechaza declaraciones parciales o incompletas y protege cancelaciones, doble
  clic y cambios de contexto. No cambia nombre, fecha, arquetipo, nodos ni
  posiciones. Las otras siete variantes conservan su ruta existente. Véanse la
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
- Inicio primero o segundo, con robo nativo de la sexta carta según el orden
  físico declarado. Con ambas barajas, manos y órdenes se puede preparar un
  primer turno rival con acciones reales, elegir una de sus historias verificadas
  y analizar desde el campo alcanzado. Durante esa preparación se declinan las
  respuestas opcionales propias. Se conserva la alternativa explícita de pase;
  la preparación no demuestra un turno rival óptimo ni una defensa representativa.
- Historia nativa importable y exportable, comprobada desde las barajas físicas
  iniciales antes de cada continuación. Se validan bindings, respuestas, mensajes,
  snapshots, solicitudes y registros; se preservan la invocación normal consumida,
  restricciones por turno y efectos pendientes. El contrato exige una pausa nativa
  válida, hasta 256 respuestas y 8 MiB; rechaza duelos terminados, trazas alteradas,
  bindings incompatibles y colocaciones arbitrarias. La exportación exige otra
  ejecución nueva. Véanse [motor de historia](../src/app/universal-core-history.js),
  [pruebas nativas](../tests/universal_core_history_native.mjs) y
  [flujo en el HTML](../tests/universal_history_browser.py).
- Horizonte configurable de uno a tres turnos propios. Se cuentan los mensajes
  nativos de inicio de turno por jugador, incluidos saltos o repeticiones, sin
  asumir alternancia para certificar el final. La reproducción comprueba otra
  vez el horizonte y las decisiones intermedias. Al reanudar una historia, se
  cuentan uno a tres turnos propios desde la pausa alcanzada, sin reiniciar el
  duelo. Las métricas nuevas no vuelven a atribuir daño del prefijo previo. Las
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
  ofrecida. El historial rival preparado sigue siendo un escenario totalmente
  declarado y condicionado; no incorpora una política de información oculta.
- Comparación adversarial opcional de un turno propio. Un árbol AND/OR vuelve
  a crear cada historial de respuestas en una instancia nativa: las decisiones
  propias maximizan y las rivales minimizan el criterio declarado. Conserva todas
  las respuestas enumeradas, incluidas colocaciones y barajados de mano; no
  fusiona consultas iguales ni elimina posibles diferencias de uso o historia.
  El criterio lexicográfico prioriza resultado nativo, recursos/campo o daño,
  ATK visible y los desempates declarados; no es una calibración competitiva.
  Sólo un árbol completo y una reproducción nueva acreditan su valor finito.
  Límites de tiempo, nodos, respuestas, cola o enumeración y errores de script
  dejan ramas desconocidas, sin cota demostrada. La rama principal se reproduce
  nuevamente antes de mostrarse; un óptimo de pasar conserva su evidencia y no
  crea un vídeo artificial. Se requieren ambas barajas, manos, órdenes y semilla;
  no combina este modo con tandas de manos ni horizontes de varios turnos.
  Las pruebas nativas comparan Sparks y una respuesta real de Ash a Upstart:
  [motor](../src/app/universal-core-adversarial.js),
  [modelos](../tests/universal_core_adversarial.cjs),
  [escenarios nativos](../tests/universal_core_adversarial_native.mjs),
  [prueba del HTML](universal-validation/376/adversarial-browser-report.json).
  Esta última adapta expresamente las cabeceras del fixture Node al binding del
  navegador y exige revalidar íntegramente su historia con el core del HTML; no
  presenta el historial original como una exportación del mismo SDK.
- Varias manos opcionales: el panel cerrado permite elegir 2, 3, 5 o 10
  permutaciones físicas con la semilla visible. Se conservan la mano y el orden
  introducidos por el usuario; cada muestra declara sus cinco cartas y el resto
  completo de la baraja. El agregado selecciona como máximo cinco líneas
  descubiertas y las reproduce de nuevo desde su propia muestra. Una cancelación
  o cambio de contexto retira toda la tanda, incluida una respuesta nativa tardía.
  No se estima probabilidad, distribución de manos, tasa de victoria ni las cinco
  mejores jugadas de la baraja. Véanse [muestreador](../src/app/universal-deck-samples.js),
  [integración](../src/app/universal-samples-workbench.js) y
  [prueba del HTML](../tests/universal_samples_browser.py).
- TCG y OCG modernos usan reglas nativas diferenciadas: TCG añade
  `TCG_SEGOC_NONPUBLIC` y `TCG_SEGOC_FIRSTTRIGGER` a `MODE_MR5`; OCG usa
  `MODE_MR5` sin esos flags. Los prompts de Tin Goldfish y Kagetokage muestran
  una diferencia real de orden público/privado. Los pools técnicos primarios
  usan máscaras 2/1; una carta sólo OCG se invoca y se rechaza en TCG. Se conserva
  `officialPoolVerified:false`: la captura técnica no acredita disponibilidad
  oficial fechada. Véanse [mapeador](../src/app/universal-core-scenario.js),
  [prueba nativa](../tests/universal_core_ocg_native.mjs) y
  [prueba del HTML](../tests/universal_ocg_browser.py).
- TCG Traditional usa las reglas modernas y los flags SEGOC de TCG, con
  la misma máscara técnica primaria 2. La auditoría de formato exige un snapshot
  completo y aplicable, deriva las prohibidas a una copia limitada y suma aliases
  y copias entre Main, Extra y Side. Una lista ausente o incompatible bloquea
  el análisis antes de importar o ejecutar. Las restricciones retenidas forman
  parte del binding; no se certifica disponibilidad oficial fechada. La prueba
  nativa ejecuta Pot of Greed y su robo real de dos cartas primero y segundo,
  usando restricciones sintéticas expresamente identificadas:
  [prueba nativa](../tests/universal_core_traditional_native.mjs),
  [interfaz](../tests/universal_traditional_browser.py).
- Reproductores en los contenedores originales Alpha1285, con ejecución nueva
  antes de mostrar cada vídeo e invalidación al cambiar mano, baraja, reglas,
  horizonte o política rival. Los controles secundarios permanecen en el panel
  cerrado; se verifican puntos de geometría de escritorio y móvil emulado.
  Las continuaciones empiezan en el estado de su historia y permiten retroceder
  por el prefijo completo. Cada vídeo de una muestra identifica su mano física.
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
  los tres escenarios originales y dos adicionales OCG, con cinco reproducciones
  nuevas antes de instalarlo. El gate OCG comprueba robo/LP y orden de activación
  de un efecto público frente a uno privado. Un fallo Lua coherente con sus hashes,
  no ejercitado por los tres casos originales, se rechaza mediante ese gate:
  [prueba adicional](../src/app/universal-core-format-probe.js) y
  [regresión nativa](../tests/universal_core_format_probe_native.mjs).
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
workflow, preservando los demás objetos de `master`. Ese productor fijado
mantiene tres escenarios genéricos y cuatro de perspectiva; los dos escenarios
OCG nuevos están en el consumidor de este HTML. No se atribuye esa ampliación
al workflow remoto ni se presenta su corpus fijo como certificación TCG/OCG.

Existe evidencia de estas ejecuciones completadas correctamente:

- [Manual 51885599584](https://github.com/socramgns/MODERN/actions/runs/51885599584).
- [Programada 51926027667](https://github.com/socramgns/MODERN/actions/runs/51926027667).
- [Programada 51954420494](https://github.com/socramgns/MODERN/actions/runs/51954420494).
- [Programada 52015614229](https://github.com/socramgns/MODERN/actions/runs/52015614229),
  ya desde el workflow regular después de retirar la programación de arranque.
- [Programada 52066357076](https://github.com/socramgns/MODERN/actions/runs/52066357076).
- [Programada 52117039256](https://github.com/socramgns/MODERN/actions/runs/52117039256),
  ambas con conclusión `success` desde el commit regular `76c63ed…`.
- [Programada 52181311625](https://github.com/socramgns/MODERN/actions/runs/52181311625),
  completada correctamente desde el mismo workflow regular.

La referencia histórica usada al construir entregas anteriores fue **1002**, commit
`eb9974022b5cdee82ea92a86cf1c6c1251ce02b8` del canal
`actualizaciones/analizador-yugioh`: 24.586 registros, 24.574 entradas utilizables,
12 exclusiones y 23.085 archivos Lua. Conserva los objetos de aplicación del
canal compartido. El manifiesto, los bindings, las fuentes, las regresiones
nativas y los metadatos reales de GitHub están en la
[evidencia histórica de construcción](universal-validation/native-feed-current-publication.json).
Después se verificó la revisión **1003**, commit
`047fb8e0fd5da62bf447aecba235d9d8e76cd515`, con otra revisión real de CardScripts
y el mismo core/SDK. La entrega anterior `a788a9ed…` la instaló por HTTPS y
volvió a analizar y reproducir jugadas sin reconstruir sus bytes. La
[evidencia posterior](universal-validation/native-feed-postbuild-publication.json)
comprueba todos los objetos del canal ajenos a `native-rules/` sin cambios.
La [secuencia 1001](universal-validation/native-feed-1001-publication.json) se
conserva como evidencia histórica, sin sustituir la identificación del paquete
actual. Estos recuentos tampoco miden cobertura de efectos.

Para la entrega 37.5 se observó la revisión remota **1005**, commit
`a99a368b1db5100a1afd31924bd9b50e54fe2379`, con BabelCDB
`9dca79decba18fb0cdd1fa036867945b6a5c915e` y CardScripts
`247f3ba97eb1e163a64d8cb7c45262254b7db6a2`.
La [evidencia de 1005](universal-validation/native-feed-1005-publication.json)
se conserva separada de las capturas históricas de 1002 y 1003. La prueba HTTPS
sobre los bytes finales 37.5 instaló 1005 y completó sus 21 comprobaciones, con
TLS y proveedor reales, sin reconstruir el HTML para recibir ese paquete.

La referencia inmutable de construcción de 37.6 es **1005**, commit
`a99a368b1db5100a1afd31924bd9b50e54fe2379`, conservada en la
[evidencia de construcción actual](universal-validation/native-feed-build-reference.json).
Después de construir se observó **1006**, commit
`32e3e3dbce60d89efe74b63121bb6d9d54163e1a`, con BabelCDB
`16eb696437fafa64de5c35b9149ca74fa2f6a4ad` y CardScripts
`ca76cb2d7c7cffb886d6dea1548a34129e9cb8c4`. La [evidencia de 1006](universal-validation/native-feed-1006-publication.json)
identifica el HTML 37.6, la instalación real por HTTPS y sus 21 comprobaciones
con proveedor, TLS y core reales, análisis, vídeos y restauración. Verifica
también los dos objetos del otro canal preservados. Recibir 1006 no modifica
la referencia congelada 1005 usada al construir. Las pruebas de paquetes
anteriores conservan su identidad histórica.

El servidor puede producir paquetes con el HTML cerrado. El cliente necesita
abrirse para recibirlos. GitHub puede retrasar una ejecución programada y no
se promete una hora exacta. Los paquetes deben ser compatibles con el core/SDK
incorporados; sustituir el núcleo requiere construir y entregar otro HTML.

## Trabajo que sigue abierto para el objetivo completo

1. **Historia y rival inicial.** Ampliar las historias y barajas verificadas y
   medir reconstrucciones más largas, dentro del contrato de 256 respuestas y
   8 MiB. La preparación rival y la reanudación ya ejecutan jugadas reales;
   falta justificar su calidad estratégica y ampliar interacciones. `setup` y
   `duelMode` siguen rechazados: un campo sin historia no acredita usos previos.
2. **Evaluación estratégica.** Ampliar el árbol adversarial declarado hacia
   más barajas, objetivos y horizontes, y completar política de información
   oculta y muestras justificadas. Un valor demostrado para un árbol finito
   no representa robustez general ni cubre las ramas que agotaron el presupuesto.
3. **Recomendaciones de la baraja completa.** CALCULAR analiza una mano o una
   tanda opcional de permutaciones explícitas. Falta justificar su distribución
   y representatividad. Ampliar corpus de barajas reales, objetivos y referencias;
   medir los presupuestos. Recursos, ATK y daño observados no prueban las cinco
   mejores jugadas globales ni tasas de victoria.
4. **Formatos completos.** El motor general ejecuta TCG Advanced, Traditional
   y OCG modernos con sus flags y restricciones técnicos. Faltan pools oficiales fechados y procedencia por región,
   más regresiones y simulación nativa para las otras siete variantes, con Skills,
   desbloqueos, Legend y reglas históricas donde correspondan. Sus rutas existentes no acreditan simulación nativa universal.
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
node tests/universal_core_history.cjs
node tests/universal_core_history_native.mjs
node tests/universal_core_ocg_native.mjs
node tests/universal_core_traditional_native.mjs
node tests/universal_core_adversarial.cjs
node tests/universal_core_adversarial_native.mjs
node tests/universal_core_deck_corpus_native.mjs
node tests/universal_core_format_probe_native.mjs
node tests/universal_deck_samples.cjs
node tests/universal_deck_samples_native.mjs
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
python tools/build_universal_html.py --base /workspace/Analizador_YuGiOh_R37.html --source-archive .cache/universal/corresponding-source.tar.gz --output dist/Analizador_YuGiOh_Desarrollo_376_final.html
python tests/universal_html_browser.py --html dist/Analizador_YuGiOh_Desarrollo_376_final.html --report .cache/universal/376/html-browser-report.json
python tests/universal_catalogue_browser.py --html dist/Analizador_YuGiOh_Desarrollo_376_final.html --report .cache/universal/376/catalogue-browser-report.json
python tests/universal_deck_entry_browser.py --html dist/Analizador_YuGiOh_Desarrollo_376_final.html --report .cache/universal/376/main-entry-browser-report.json
python tests/universal_rules_browser.py --html dist/Analizador_YuGiOh_Desarrollo_376_final.html --report .cache/universal/376/rules-browser-report.json
python tests/universal_turn_browser.py --html dist/Analizador_YuGiOh_Desarrollo_376_final.html --report .cache/universal/376/turn-browser-report.json
python tests/universal_history_browser.py --html dist/Analizador_YuGiOh_Desarrollo_376_final.html --report .cache/universal/376/history-browser-report.json
python tests/universal_ocg_browser.py --html dist/Analizador_YuGiOh_Desarrollo_376_final.html --fixtures .cache/universal/ocg-native-report.json --report .cache/universal/376/ocg-browser-report.json
python tests/universal_samples_browser.py --html dist/Analizador_YuGiOh_Desarrollo_376_final.html --report .cache/universal/376/samples-browser-report.json
python tests/universal_traditional_browser.py --html dist/Analizador_YuGiOh_Desarrollo_376_final.html --report .cache/universal/376/traditional-browser-report.json
python tests/universal_adversarial_browser.py --html dist/Analizador_YuGiOh_Desarrollo_376_final.html --report .cache/universal/376/adversarial-browser-report.json
python tests/universal_rules_live.py --html dist/Analizador_YuGiOh_Desarrollo_376_final.html --commit 32e3e3dbce60d89efe74b63121bb6d9d54163e1a --sequence 1006 --report .cache/universal/376/rules-live-report.json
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
