# Estado del motor general

La [auditoría de cierre del 31 de diciembre de 2026](AUDITORIA_CIERRE_UNIVERSAL_379.md)
distingue la entrega 37.8 de las mejoras 37.9 en código. El nuevo productor se
ejecutó y publicó una familia compatible, pero la validación de desarrollo tiene
una regresión adversarial pendiente y el HTML final 37.9 aún no está aprobado.
No se declara cerrado el objetivo universal.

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

La [auditoría con fuentes EDOPro y Konami](AUDITORIA_UNIVERSAL_EDOPRO.md)
conserva sus hallazgos sobre 37.7. La [reparación posterior 37.8](CAMBIOS_MOTOR_GENERAL_378.md)
corrige el contrato de declaraciones admitidas y añade pruebas nativas y del
HTML, manteniendo explícitos el universo técnico, los programas desconocidos y
los límites estratégicos. El informe histórico de auditoría no se reescribe.

## Archivo identificado y alcance de las pruebas

El HTML de desarrollo 37.8 tiene SHA-256 `f8dfa216032be47b42cc38423d74eebadf10fabf15816926d42929fd84cfec57`,
build `5f1e39ab3c7a40374fadbecae9a0404dead636c2a94cc0171e67a7c49457828b` y
32.400.764 bytes. Las 14 suites finales reúnen 337 comprobaciones.
Cada informe acredita exclusivamente su campo `htmlSha256`:
[validación conjunta](universal-validation/378/artifact-validation.json).

**HTML publicado en la rama de desarrollo y descarga HTTPS verificada.**
[Archivo inmutable 37.8](https://raw.githubusercontent.com/socramgns/MODERN/c6679c1686b37a356f197e192a21a4c4d6f67bc9/Analizador_YuGiOh.html); HTTP 200, 32.400.764 bytes y SHA-256
idéntico al HTML probado: [recibo de descarga](universal-validation/378/remote-html-download.json).
La publicación estable anterior permanece identificada por su propio hash.

La [prueba Speed/Rush](universal-validation/378/speed-rush-browser-report.json)
completó sus 50 comprobaciones sobre este archivo. En la continuación Rush
partió de una historia nativa de 22 respuestas y seleccionó 120 segundos desde
el control real: descubrió dos líneas con reproducción nueva y vídeos. El
[diagnóstico anterior de presupuestos](universal-validation/377/rush-continuation-ui-budget-diagnosis.json)
conserva el resultado incompleto de 60 segundos sobre 37.7. No se transfieren
sus resultados al HTML nuevo ni se garantiza el mismo número de líneas con
otro presupuesto o una ejecución distinta.

Las pruebas de módulos y las ejecuciones nativas independientes acreditan sus
escenarios declarados. Las pruebas de navegador comprueban además la integración
del HTML exacto, controles y reproductores. Las respuestas HTTP artificiales se
distinguen de la prueba HTTPS del proveedor real. Los informes de
[37.7](universal-validation/377/), [37.6](universal-validation/376/) y los
anteriores conservan su identidad histórica; sus resultados no se transfieren.

| Informe sobre el HTML 37.8 | Comprobaciones | Alcance |
| --- | --- | --- |
| [Integración y disposición](universal-validation/378/html-browser-report.json) | 13 | Geometría Alpha1285 a 1366/390 píxeles, importación, core, vídeos, ruta anterior y fuentes. |
| [Catálogo coordinado](universal-validation/378/catalogue-browser-report.json) | 19 | ID alternativo, coste/búsqueda de Melody, bytes reales 1001, identidad Rush posterior, límites de formato, restauración y reversión. |
| [Botón CALCULAR](universal-validation/378/main-entry-browser-report.json) | 14 | Importación y botón reales, mano reproducible o declarada, posiciones y rechazo de declaraciones incompletas. |
| [Perspectiva, rival y horizonte](universal-validation/378/turn-browser-report.json) | 24 | Robo al comenzar segundo, rival declarado, respuestas condicionadas, dos turnos propios y vídeos. |
| [Fallos de actualización](universal-validation/378/rules-browser-report.json) | 22 | Core e IndexedDB reales con HTTP artificial explícito; integridad, efectos incorrectos, gate OCG, concurrencia y recuperación. |
| [Canal HTTPS real](universal-validation/378/rules-live-report.json) | 21 | Instalación real 1009, análisis, vídeos, restauración sin red y opción general automática. |
| [Varias manos](universal-validation/378/samples-browser-report.json) | 26 | Tandas físicas, mano visible conservada, límites por presupuesto, vídeos, cancelación, semilla y alternancia con el motor anterior. |
| [Historia y turno rival previo](universal-validation/378/history-browser-report.json) | 26 | Preparación rival, reconstrucción, importación/exportación, horizonte relativo y rechazo de alteraciones. |
| [OCG moderno](universal-validation/378/ocg-browser-report.json) | 23 | Construcción, flags y pool técnicos, primero/segundo, CALCULAR, vídeos y rechazo de formato incompatible. |
| [TCG Traditional](universal-validation/378/traditional-browser-report.json) | 25 | Lista derivada, copias/aliases, Pot of Greed, CALCULAR, binding e importaciones rechazadas sin mutación. |
| [Comparación adversarial](universal-validation/378/adversarial-browser-report.json) | 20 | Árbol Sparks completo y daño, Ash y preferencia de pasar, límites desconocidos, router y modos incompatibles. |
| [Speed y Rush](universal-validation/378/speed-rush-browser-report.json) | 50 | Mano de cuatro, construcciones declaradas, reglas nativas, CALCULAR, zonas, historia y vídeos en sus contenedores. |
| [Políticas observables](universal-validation/378/observable-policy-browser-report.json) | 30 | Tablas fijas, alternativas rivales con historias reconstruidas, decisiones observables consistentes, peor rama reproducida, importación/exportación y exclusión de tareas. |
| [Declaraciones de nombres](universal-validation/378/announce-browser-report.json) | 24 | Pausas nativas anteriores al mensaje 142, importación real, nuevas decisiones y acciones, costes conservados, movimiento real de Blue-Eyes y reproducciones nuevas. |

Las [pruebas fuente actuales](universal-validation/378/integration378-source-report.json)
reúnen 24 suites de modelos y 14 suites nativas con 95 comprobaciones de
escenarios. Registran las dependencias efectivas sin cambios durante esa época.
Los modelos comunicaron 446 grupos; dos suites no publican contador estructurado,
por lo que no es un total completo. El [recibo de fuentes](universal-validation/378/source-verification-receipt.json)
y el [archivo de ejecución](universal-validation/378/source-execution-evidence.tar.gz)
conservan entradas, salidas y hashes. Este último tiene 32.557.894 bytes y
SHA-256 `10fa3eb04b23f74527716dc112a2bdf9bb8d582230b16da51b8ebc9d6084826b`.
Esta época de pruebas fuente no afirma identidad de los tests de navegador
posteriores, cuyos propios hashes quedan registrados en sus informes.

El enumerador suma 30 grupos focalizados; once fallaban antes de la reparación
y pasan después: [contraste](universal-validation/378/announce-models-red-green.json).
Los tres casos nativos nuevos usan nueve motores nuevos. Se mantienen nueve
escenarios Speed/Rush, cinco de políticas y las regresiones anteriores. Ninguno
de estos recuentos certifica todos los efectos ni sustituye el HTML empaquetado.

La prueba de manos conserva una primera tanda positiva y distingue reproducir
el orden físico con la misma semilla de redescubrir una línea dentro del plazo.
Los ajustes del contrato y los intentos anteriores se registran por separado:
[procedencia](universal-validation/378/samples-contract378-provenance.json).

El recibo identifica 31 módulos. La [comprobación de fuentes](universal-validation/378/integration378-html-source-binding.json)
vincula esos módulos y los artefactos con el HTML exacto. La
[interfaz con respuestas controladas](universal-validation/378/ui-fixtures378-report.json)
registra 15 comprobaciones por separado; no es una ejecución del core real.
Las fuentes incorporadas y sus avisos reúnen 287 archivos, SHA-256
`a23739f33a5c60fef34fcfd99eca111157caa7c6987cba2b4cda6cd4ce6baa4c`:
[manifiesto](universal-validation/378/corresponding-source-manifest.json).
No se utilizaron dispositivos físicos ni lectores de pantalla; la apertura
directa sigue pendiente.

## Avance implementado y comprobaciones disponibles

- Motor WASM API 11.0, SDK corregido y efectos Lua fijados por commit. La captura
  incorporada contiene 24.575 registros con procedencia, de los que 24.563 tienen
  datos estructurales utilizables; 12 se excluyen por carecer de tipo. Incorpora
  23.060 archivos Lua. Estas cifras no miden efectos verificados.
- Declaraciones de carta con metadatos completos y filtro de opcodes admitidos
  del SDK antes del límite de respuestas. Cada registro examinado consume trabajo;
  truncamiento y programas sin equivalencia demostrada conservan UNKNOWN. Los
  casos Prohibition y Lullaby acreditan coste, declaración, consecuencias e
  historia, sin certificar un pool oficial ni el mejor nombre. Las políticas
  propias siguen sin admitir el mensaje 142 y la agrupación visual de nombres
  por campo no se ha corregido: [cambios y límites](CAMBIOS_MOTOR_GENERAL_378.md).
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
- En 37.7, con el paquete real 1007 se repitieron de forma aislada los cuatro recorridos
  de Spark, Spirit y Melody, con doce instancias nativas y validación nueva de sus
  historias: [procedencia y alcance](universal-validation/377/postfeed1007-deck-corpus-provenance.json),
  [resultados nativos](universal-validation/377/postfeed1007-deck-corpus-native-report.json).
  Son recorridos explícitos del protocolo con datos actualizados y SDK Node
  fijado; no ejecutan el HTML directamente ni prueban descubrimiento de búsqueda.
  Los cuatro módulos de ejecución se cotejaron con el recibo del HTML 37.7:
  [comprobación de módulos](universal-validation/377/postfeed1007-deck-corpus-release-html-binding.json).
  No añadieron suites distintas a las trece nativas de 37.7 ni ampliaron los cinco casos del
  gate de instalación del consumidor.
- CALCULAR se integra con TCG Advanced, Traditional, OCG moderno, Speed Duel
  sin Skills y Rush Duel mediante el botón existente. Si la mano está vacía,
  el muestreador físico con semilla declara cinco cartas en los tres modernos
  o cuatro en Speed/Rush y el orden restante. Conserva una declaración completa
  y rechaza las parciales. Mantiene cancelación, doble clic y cambios de contexto
  sin cambiar nombre, fecha, arquetipo, nodos ni posiciones. Las otras cinco
  variantes conservan su ruta existente. Véanse la
  [integración](../src/app/universal-deck-entry.js), sus
  [pruebas de modelo](../tests/universal_deck_entry.cjs) y el
  [flujo real en navegador](../tests/universal_deck_entry_browser.py).
- Búsqueda acotada por historial completo de respuestas. El panel cerrado deja
  elegir 14, 30, 60 o 120 segundos de exploración de una mano, con 14 por defecto;
  las políticas observables comparten esta selección y las tandas conservan su
  presupuesto separado por muestra. Preparar o reconstruir historias y las
  reproducciones nuevas pueden añadir tiempo. Tras la inicialización, la petición
  de búsqueda reserva 60 segundos adicionales al presupuesto válido declarado,
  con un tope de 180 segundos. Un presupuesto mayor no garantiza
  completar todas las ramas ni encontrar cinco jugadas. Se conserva Stop y la
  invalidación por contexto. Se reparte el presupuesto entre acciones iniciales
  y se da prioridad para completar procedimientos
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
- Inicio primero o segundo con robo nativo según el formato y el orden físico:
  sexta carta de los formatos modernos al comenzar segundo, quinta en Speed y
  relleno Rush hasta cinco con al menos un robo, también al comenzar primero. Con ambas barajas, manos y órdenes se puede preparar un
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
  [prueba del HTML](universal-validation/378/adversarial-browser-report.json).
  Esta última adapta expresamente las cabeceras del fixture Node al binding del
  navegador y exige revalidar íntegramente su historia con el core del HTML; no
  presenta el historial original como una exportación del mismo SDK.
- Políticas observables fijas: el panel cerrado importa un JSON de hasta cinco
  tablas y diez alternativas rivales con baraja propia idéntica, semilla, contexto
  e historias nativas verificadas. La observación oculta identidades rivales de
  mano, Deck y Extra Deck privados, cartas boca abajo y órdenes de Deck. Una misma
  observación propia obliga a la misma decisión en todas las alternativas; el
  rival minimiza entre sus respuestas legales. La evaluación abarca un turno
  propio y sólo compara las tablas importadas: no las sintetiza ni supone una
  población de manos. Una decisión no admitida, ausente o ambigua, un límite o
  una rama sin terminar conserva UNKNOWN. Sólo políticas completas permiten una
  peor rama con reproducción nueva; pasar no crea un combo artificial. Las
  reproducciones identifican cada tabla y pueden incluir una política inferior
  a pasar para comparar sus consecuencias. La traza cerrada permite guardar
  una política de una jugada validada nuevamente:
  [motor](../src/app/universal-observable-policy.js),
  [panel](../src/app/universal-policy-workbench.js),
  [modelos](../tests/universal_observable_policy.cjs),
  [cinco escenarios nativos](../tests/universal_observable_policy_native.mjs).
  La prueba nativa contrapone Ash en mano y en Deck manteniendo la observación
  propia. La prueba de navegador adapta expresamente sólo las cabeceras del
  fixture Node al SDK incorporado y exige reconstruir la historia completa;
  no afirma que los registros originales pertenezcan al mismo SDK.
- Varias manos opcionales: el panel cerrado permite elegir 2, 3, 5 o 10
  permutaciones físicas con la semilla visible. Se conservan la mano y el orden
  introducidos por el usuario; cada muestra declara cinco cartas en los formatos
  modernos o cuatro en Speed/Rush y el resto completo de la baraja. El agregado
  selecciona como máximo cinco líneas descubiertas y las reproduce de nuevo
  desde su propia muestra. Conserva qué muestras agotaron su presupuesto sin
  jugadas verificadas y agrega sólo las líneas comprobadas. Una cancelación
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
- Speed Duel sin Skills usa reglas nativas `MODE_SPEED`, flags SEGOC de TCG,
  LP 4.000, mano inicial de cuatro, Main 20–30 y Extra/Side hasta seis. Conserva
  una invocación normal, tres zonas centrales y ausencia de Main Phase 2. La
  máscara 64 de Babel identifica Skills y no un inventario de impresiones Speed:
  la construcción exige pool fechado, evento y restricciones completos y
  aplicables. Las declaraciones sintéticas de prueba no certifican fuentes
  oficiales. Rechaza Skills antes de importar o ejecutar.
- Rush Duel usa `MODE_RUSH`, LP 8.000, mano de cuatro, Main 40–60 y Extra/Side
  hasta quince. El core ejecuta el relleno hasta cinco con al menos un robo y
  las invocaciones normales repetidas respetando tributos y tres zonas; no hay
  Standby ni Main Phase 2. Sólo acepta registros exactos de `cards-rush.cdb`
  con datos estructurales coincidentes. Legend limita Main+Extra a una carta
  por categoría monstruo, magia o trampa. La evidencia dinámica exige catálogo,
  backend y recibo de fuente Rush activos y coherentes; rechaza divergencias.
  Son reglas técnicas y no una certificación de disponibilidad oficial fechada:
  [nueve escenarios nativos](../tests/universal_core_speed_rush_native.mjs),
  [contexto Legend](../tests/native_rush_legend_context.cjs).
- Reproductores en los contenedores originales Alpha1285. En Speed/Rush se
  conservan los cinco huecos del dibujo y se marcan inactivos los dos exteriores,
  sin trasladar las tres zonas centrales. Se exige ejecución nueva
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
  de alias. La proyección incorpora además 2.467 identidades Rush utilizables por
  passcode y fuente exactos, excluye tres registros sin tipo y conserva procedencia
  separada de la base primaria. El paquete real 1001 aporta el passcode Rush
  160462005: se admite sólo como Rush y permanece visible sin resolver al revertir
  a datos anteriores; no se convierte en carta TCG ni se ejecuta sin datos. Las
  identidades históricas o desconocidas tampoco se promueven por nombre.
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
[evidencia histórica de construcción 37.6](universal-validation/native-feed-build-reference.json).
Después de construir se observó **1006**, commit
`32e3e3dbce60d89efe74b63121bb6d9d54163e1a`, con BabelCDB
`16eb696437fafa64de5c35b9149ca74fa2f6a4ad` y CardScripts
`ca76cb2d7c7cffb886d6dea1548a34129e9cb8c4`. La [evidencia de 1006](universal-validation/native-feed-1006-publication.json)
identifica el HTML 37.6, la instalación real por HTTPS y sus 21 comprobaciones
con proveedor, TLS y core reales, análisis, vídeos y restauración. Verifica
también los dos objetos del otro canal preservados. Recibir 1006 no modifica
la referencia congelada 1005 usada al construir. Las pruebas de paquetes
anteriores conservan su identidad histórica.

Para 37.7 se congeló una referencia nueva a **1006** en
[native-feed-build-reference-377.json](universal-validation/native-feed-build-reference-377.json),
sin reescribir la referencia 1005 de 37.6. Después se observó **1007**, commit
`ca66a0dcfe4be651e391f358e6ceea264f0a0eab`. El HTML 37.7 instaló ese paquete y
pasó 21 comprobaciones con proveedor, TLS y core reales, análisis, vídeos y
restauración: [informe HTTPS](universal-validation/377/rules-live-report.json),
[evidencia de publicación 1007](universal-validation/native-feed-1007-publication.json).
Las últimas ejecuciones programadas
[52244029629](https://github.com/socramgns/MODERN/actions/runs/52244029629),
[52401815329](https://github.com/socramgns/MODERN/actions/runs/52401815329) y
[52472766962](https://github.com/socramgns/MODERN/actions/runs/52472766962)
completaron correctamente el mismo workflow regular; ese registro histórico reunió
nueve programadas y una manual, sin atribuir a cada una un paquete nuevo si los datos no cambiaron.

Para 37.8 se congeló [1007 como canal conocido al construir](universal-validation/native-feed-build-reference-378.json),
sin cambiar los datos iniciales incorporados ni su archivo de fuentes. Después
el HTML instaló **1009**, commit `23c41b70710b0f9c58aa293cf0856eaffc3f1dd0`, y
pasó 21 comprobaciones con proveedor, TLS y core reales:
[informe HTTPS](universal-validation/378/rules-live-report.json),
[publicación compatible](universal-validation/native-feed-378-publication.json).
El registro actual conserva once ejecuciones programadas y una manual con éxito.
El productor fijado y los cinco casos del gate de instalación no se ampliaron
por añadir las pruebas separadas de declaraciones. No se transfieren a 1009 los
cuatro recorridos adicionales que sólo se ejecutaron sobre 1007.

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
2. **Evaluación estratégica.** Ampliar el árbol adversarial y la evaluación de
   tablas observables hacia más barajas, objetivos y horizontes. Faltan síntesis
   de políticas, memoria, decisiones más amplias y alternativas con muestras
   justificadas. Un valor finito entre tablas fijas no representa robustez
   general, cobertura de rivales no declarados ni las ramas desconocidas.
3. **Recomendaciones de la baraja completa.** CALCULAR analiza una mano o una
   tanda opcional de permutaciones explícitas. Falta justificar su distribución
   y representatividad. Ampliar corpus de barajas reales, objetivos y referencias;
   medir los presupuestos. Recursos, ATK y daño observados no prueban las cinco
   mejores jugadas globales ni tasas de victoria.
4. **Formatos completos.** Hay ejecución técnica de TCG Advanced, Traditional,
   OCG moderno, Speed sin Skills y Rush. Faltan inventarios oficiales fechados
   por región/plataforma y corpus más amplios. Master Duel, Duel Links Speed,
   Duel Links Rush, GOAT y Time Wizard siguen sin ejecución nativa general.
   Completar Skills, desbloqueos y reglas históricas donde correspondan; la
   comprobación Legend técnica no certifica disponibilidad oficial.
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
node tests/universal_core_decisions.cjs
node tests/universal_announce_card_native.mjs
node tests/universal_core_search_native.mjs
node tests/universal_core_scenario.cjs
node tests/universal_core_history.cjs
node tests/universal_core_history_native.mjs
node tests/universal_core_ocg_native.mjs
node tests/universal_core_traditional_native.mjs
node tests/universal_core_speed_rush_native.mjs
node tests/native_rush_legend_context.cjs
node tests/universal_observable_policy.cjs
node tests/universal_observable_policy_native.mjs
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
node tests/universal_backend_deadline.cjs
python tests/universal_ui.py
python tools/build_universal_rules_release.py --sequence 2
node tests/universal_rules.cjs
python tools/build_universal_sources.py
python tools/build_universal_html.py --base /workspace/Analizador_YuGiOh_R37.html --source-archive .cache/universal/corresponding-source.tar.gz --feed-reference docs/universal-validation/native-feed-build-reference-378.json --output dist/Analizador_YuGiOh_Desarrollo_378_candidate.html
python tests/universal_html_browser.py --html dist/Analizador_YuGiOh_Desarrollo_378_candidate.html --report .cache/universal/378/html-browser-report.json
python tests/universal_catalogue_browser.py --html dist/Analizador_YuGiOh_Desarrollo_378_candidate.html --report .cache/universal/378/catalogue-browser-report.json
python tests/universal_deck_entry_browser.py --html dist/Analizador_YuGiOh_Desarrollo_378_candidate.html --report .cache/universal/378/main-entry-browser-report.json
python tests/universal_rules_browser.py --html dist/Analizador_YuGiOh_Desarrollo_378_candidate.html --report .cache/universal/378/rules-browser-report.json
python tests/universal_turn_browser.py --html dist/Analizador_YuGiOh_Desarrollo_378_candidate.html --report .cache/universal/378/turn-browser-report.json
python tests/universal_history_browser.py --html dist/Analizador_YuGiOh_Desarrollo_378_candidate.html --report .cache/universal/378/history-browser-report.json
python tests/universal_ocg_browser.py --html dist/Analizador_YuGiOh_Desarrollo_378_candidate.html --fixtures .cache/universal/ocg-native-report.json --report .cache/universal/378/ocg-browser-report.json
python tests/universal_samples_browser.py --html dist/Analizador_YuGiOh_Desarrollo_378_candidate.html --report .cache/universal/378/samples-browser-report.json
python tests/universal_traditional_browser.py --html dist/Analizador_YuGiOh_Desarrollo_378_candidate.html --report .cache/universal/378/traditional-browser-report.json
python tests/universal_adversarial_browser.py --html dist/Analizador_YuGiOh_Desarrollo_378_candidate.html --report .cache/universal/378/adversarial-browser-report.json
python tests/universal_speed_rush_browser.py --html dist/Analizador_YuGiOh_Desarrollo_378_candidate.html --report .cache/universal/378/speed-rush-browser-report.json
python tests/universal_observable_policy_browser.py --html dist/Analizador_YuGiOh_Desarrollo_378_candidate.html --report .cache/universal/378/observable-policy-browser-report.json
python tests/universal_announce_card_browser.py --html dist/Analizador_YuGiOh_Desarrollo_378_candidate.html --report .cache/universal/378/announce-browser-report.json
python tests/universal_rules_live.py --html dist/Analizador_YuGiOh_Desarrollo_378_candidate.html --commit 23c41b70710b0f9c58aa293cf0856eaffc3f1dd0 --sequence 1009 --report .cache/universal/378/rules-live-report.json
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
