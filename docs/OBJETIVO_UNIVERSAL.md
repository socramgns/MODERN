# Cierre del proyecto completo: analizador universal autoactualizable

Esta matriz controla el objetivo completo solicitado por el usuario: un único
HTML que conserve la disposición visual Alpha1285, permita crear o importar una
baraja, analice jugadas legales y muestre hasta cinco reproducciones útiles,
manteniendo actualizados los datos y efectos. No sustituye ese objetivo por el
cierre de una revisión, una familia de cartas o una suite de pruebas.

La puntuación competitiva **provisional** y el importador preparado son una
decisión aceptada por el usuario. No se exige obtener un nuevo conjunto de
resultados de torneo para continuar el desarrollo ni se atribuyen tasas de
victoria a los resultados actuales.

## Cómo leer el estado

- **Demostrado**: existe implementación y evidencia del comportamiento concreto
  indicado; no certifica otros comportamientos del mismo bloque.
- **Parcial**: existe una parte funcional, pero falta al menos una condición
  necesaria del criterio completo.
- **Pendiente**: no hay implementación o evidencia suficiente para cerrarlo.
- **P0**: bloquea la promesa principal; **P1**: bloquea una entrega general
  fiable. Ambas prioridades deben cerrarse para declarar completado el producto.

El HTML de desarrollo construido en esta tanda tiene SHA-256
`a788a9ed28dffbf047d065f97a7b4de87f872bc978c2fe3e7efc9e4bbed784eb`
y build `28034500ac9727a10fa5e953f10e03e7ed578f70fc93497f73a00e83bd22e117`.
Se completaron seis suites de navegador con 108 comprobaciones sobre este
archivo: [informes y alcance](ESTADO_MOTOR_GENERAL.md). Cada informe sólo acredita
el HTML identificado por su campo `htmlSha256`; los informes históricos de
`a9db5092…` y `3e9fca50…` no se trasladan automáticamente a este archivo.

## Matriz de aceptación global

| ID | Prioridad | Criterio de aceptación del producto completo | Estado y evidencia actual | Qué falta para cerrarlo |
| --- | --- | --- | --- | --- |
| U01 | P0 | Entregar un solo HTML, con motor y datos iniciales incorporados, que pueda descargarse y abrirse de la forma anunciada. | **Parcial.** El archivo de desarrollo y su recibo existen. El navegador carga y ejecuta el motor sin red externa mediante HTTP local: [informe del HTML](universal-validation/html-browser-report.json), [constructor](../tools/build_universal_html.py). | Verificar el archivo final descargado mediante apertura directa en los navegadores admitidos; `fileModeVerified:false` permanece en las pruebas actuales. Registrar restricciones de almacenamiento o navegador y una alternativa de apertura comprobada cuando proceda. |
| U02 | P0 | Conservar la disposición Alpha1285 y mostrar las reproducciones necesarias sin mover los objetos originales. | **Demostrado en el alcance medido.** Geometría de los puntos de control a 1366 y 390 píxeles, paneles nuevos cerrados y vídeos en los contenedores originales: [informe del HTML](universal-validation/html-browser-report.json), [reproductor](../src/app/reference-view.js). | Mantener esas comprobaciones en cada nuevo HTML y extenderlas si se incorpora una vista nueva. No reinterpretar los puntos de control como igualdad de todos los píxeles ni prueba en un teléfono físico. |
| U03 | P0 | Importar o crear una baraja conservando cartas físicas, cantidades, zonas y contexto, sin sustituir silenciosamente identidades dudosas. | **Parcial.** Se conservan passcodes físicos, copias, aliases, zonas, mano de cinco y orden restante: [mapeador](../src/app/universal-core-scenario.js), [pruebas](../tests/universal_core_scenario.cjs), [revisión de identidades](../src/app/deck-identity-review.js). El botón CALCULAR reutiliza el muestreador físico sólo cuando la mano está vacía y conserva una declaración completa existente: [integración](../src/app/universal-deck-entry.js), [prueba del flujo](../tests/universal_deck_entry_browser.py). | Resolver o señalar identidades que impiden ejecutar la baraja y completar límites/zonas de los otros formatos. Las manos parciales y órdenes incompletos se rechazan; un nombre coincidente no constituye un mapeo de passcode. |
| U04 | P0 | Ejecutar los efectos de las cartas admitidas con sus costes, objetivos, restricciones, cadenas y límites, o explicar explícitamente el hueco. | **Parcial.** Core WASM y CardScripts incorporados; pruebas nativas de robo/LP, Xyz, ordenación, Ash, costes y búsqueda de Melody, mantenimiento, recuperación diferida y escenarios completos de 40 cartas: [pruebas nativas](../tests/universal_core_native.mjs), [perspectiva y rival](universal-validation/perspective-native-report.json), [horizonte](../tests/universal_core_horizon_native.mjs), [catálogo y ejecución](../tests/universal_catalogue_browser.py). | Ampliar el corpus versionado de interacciones y barajas, los errores de script y las regresiones de fuentes nuevas. Los registros de cartas y archivos Lua no equivalen a efectos verificados. Mantener explícita la limitación de consulta individual de materiales Xyz. |
| U05 | P0 | Analizar el comienzo primero y segundo contra una situación rival legal y declarada. | **Parcial.** Perspectivas 0/1, robo real de la sexta carta y rival importado con mano/orden completos; el turno rival previo sigue una política de pase: [informe de turnos](universal-validation/turn-browser-report.json), [mapeador](../src/app/universal-core-scenario.js). | Generar o aceptar mediante una historia verificable un primer turno rival con jugadas reales. No presentar el campo vacío de práctica o un rival que pasa como una defensa representativa. |
| U06 | P0 | Analizar campos previos e historiales relevantes sin inventar invocaciones, usos o restricciones. | **Pendiente en el motor general.** `setup` y `duelMode` se rechazan explícitamente en [scenario.create](../src/app/universal-core-scenario.js). Los procedimientos finitos del motor anterior no cierran este criterio para cualquier baraja. | Definir y ejecutar una reconstrucción nativa comprobable desde el inicio o desde un estado cuya historia pueda acreditarse; conservar usos, invocaciones, efectos pendientes y orden de las zonas. |
| U07 | P0 | Explorar continuaciones de varios turnos con robo, fases y efectos que sobreviven al turno. | **Parcial: horizonte de uno a tres turnos propios implementado.** Se cuentan los mensajes de turno reales por jugador y se vinculan a la reproducción; las pruebas nativas cubren robos, reinicio del uso de invocación normal, mantenimiento de Messenger of Peace, recuperación de Gold Sarcophagus, una invocación rival intermedia y dos declaraciones completas de 40 cartas: [búsqueda](../src/app/universal-core-search.js), [pruebas del reloj](../tests/universal_core_horizon.cjs), [pruebas nativas](../tests/universal_core_horizon_native.mjs). | Ampliar el corpus de efectos persistentes y turnos especiales, medir presupuestos con barajas representativas y completar decisiones rivales de U08. Las pruebas distinguen una línea encontrada por búsqueda de una secuencia nativa declarada y verificada; no garantizan que toda jugada diferida aparezca entre las cinco mostradas. |
| U08 | P0 | Evaluar las respuestas del rival sin atribuir información oculta ni convertir una respuesta favorable en garantía de éxito. | **Parcial.** `explore-declared` explora respuestas nativas de un rival totalmente declarado, incluidos coste y negación de Ash; los resultados son condicionados: [informe nativo](universal-validation/perspective-native-report.json), [búsqueda](../src/app/universal-core-search.js). | Análisis adversarial y objetivos explícitos frente a varias respuestas; política de información oculta y muestras justificadas. Mantener el resultado condicionado si no se ha demostrado robustez. |
| U09 | P0 | Recomendar hasta cinco jugadas distintas y útiles según un objetivo declarado y comparar su calidad con referencias. | **Parcial.** La búsqueda reparte el presupuesto entre acciones iniciales y completa procedimientos nativos de costes/objetivos; agrupa variantes de colocación sólo para presentar resultados, sin fusionar estados de búsqueda. Cada línea se vuelve a ejecutar. Los pases, robos y descartes obligatorios aislados no se publican como combos. Una enumeración nativa independiente y finita de escenarios pequeños compara resultados y puntuación, con 18 comprobaciones: [búsqueda](../src/app/universal-core-search.js), [oráculo limitado](../tests/universal_recommendation_oracle_native.mjs). CALCULAR analiza una mano declarada o una muestra reproducible de la baraja: [entrada](../src/app/universal-deck-entry.js). | Corpus de barajas diversas, referencias de calidad, objetivos y presupuestos adecuados; análisis de varias manos y su distribución. El oráculo sólo cubre el pequeño dominio declarado, excluye barajados repetibles y no demuestra optimalidad general. La clasificación ordena líneas descubiertas de esa mano; no prueba las cinco mejores de toda la baraja. Si sólo hay dos resultados distintos válidos, mostrar dos. |
| U10 | P0 | Mostrar cada jugada como una reproducción visual fiel, actual y verificable. | **Demostrado para los escenarios probados.** Se vuelve a ejecutar cada línea, se rechaza una traza alterada, se muestra la perspectiva correcta y se descartan vídeos al cambiar mano, baraja, reglas o política rival: [informe del HTML](universal-validation/html-browser-report.json), [informe de turnos](universal-validation/turn-browser-report.json), [reproductor](../src/app/reference-view.js). | Conservar esta garantía al ampliar U05–U09; añadir las nuevas acciones y eventos a las comprobaciones de fotogramas y leyendas. Un campo final sin historia no sustituye la reproducción. |
| U11 | P0 | Descargar, comprobar e instalar datos y efectos compatibles automáticamente, con recuperación segura ante fallos. | **Demostrado para el canal y core fijados.** Canal real publicado, tres pruebas nativas y tres reproducciones antes de activar un paquete, persistencia, restauración y reversión. El catálogo se prepara y guarda con las reglas; las comprobaciones automáticas respetan también la opción general de actualización: [actualizador](../src/app/universal-rules-updater.js), [preferencias](../tests/native_automatic_preferences.cjs), [informe HTTPS real](universal-validation/rules-live-report.json), [pruebas de fallos](universal-validation/rules-browser-report.json), [canal](NATIVE_RULES_FEED.md). | Mantener la compatibilidad y ampliar las regresiones de cada paquete; repetir las comprobaciones sobre cada nuevo HTML identificado por su hash. El temporizador del cliente necesita HTML abierto, opciones activadas, conexión y ausencia de análisis. Cambiar core/SDK requiere otro HTML. |
| U12 | P0 | Detectar cambios upstream, producir un paquete compatible, validarlo y mantener publicado el canal sin preparar cada revisión manualmente. | **Demostrado para las fuentes y core fijados.** Workflow activado en `master`, con productor fijado al commit probado `6eb628b…`, una ejecución manual y tres programadas completadas correctamente. Las publicaciones reales 1002 y 1003 conservan los archivos del otro canal: [evidencia usada al construir](universal-validation/native-feed-current-publication.json), [publicación posterior verificada](universal-validation/native-feed-postbuild-publication.json), [automatización](AUTOMATIZACION_REGLAS_NATIVAS.md). La programación regular es `23 */6 * * *`; se retiró el cron temporal de arranque. | Mantener y ampliar regresiones, vigilar fallos y compatibilidad de las fuentes, revisar el productor cuando cambie. GitHub no garantiza una hora exacta para cada ejecución. El servidor produce paquetes incluso con el HTML cerrado; el cliente los instala al abrirse con la actualización permitida. |
| U13 | P0 | Mantener coherencia entre el catálogo usado para elegir cartas, los datos estructurales del core y los scripts activos. | **Demostrado para el flujo TCG y los paquetes probados.** Preparación validada y commit atómico de catálogo/reglas con revisiones de ambos canales; activación conjunta, restauración, compensación y reparación sin perder historial. Se incorporan 39 passcodes de impresiones alternativas de la base primaria, conservando aliases y límites de copias; Melody se importa, paga su coste, busca y se reproduce con el core: [proyección](../src/app/native-catalog-projection.js), [transacciones](../tests/native_catalogue_transactions.cjs), [prueba integral](../tests/universal_catalogue_browser.py). | Conservar estas garantías ante altas futuras y otros formatos. Las 39 altas son impresiones alternativas, no 39 cartas nuevas distintas. Se excluye la nueva carta Rush del catálogo primario TCG; las identidades históricas o desconocidas no se promueven por coincidencia de nombre. Actualizar texto o imagen no implementa un efecto. |
| U14 | P0 | Admitir realmente las reglas, listas, pools y particularidades de los formatos que ofrece la aplicación. | **Parcial.** Existen políticas de construcción y contextos para diez variantes en [formats.js](../src/app/formats.js), pero el motor general anuncia y acepta únicamente TCG moderno. [C29 y datos R37](REVISION_DATOS_FORMATOS_R37.md) sigue abierto. | Reglas y disponibilidad fechadas por formato/región/plataforma; Skills, desbloqueos, Legend y reglas históricas donde correspondan; escenarios nativos de cada variante. Mostrar un botón, importar un dossier o validar tamaños no demuestra simulación de ese formato. |
| U15 | P1 | Mantener las funciones existentes y una ejecución fiable en el HTML final: cancelar, cambiar contexto, recuperar datos y manejar errores sin resultados obsoletos. | **Parcial en el producto completo.** Hay comprobaciones de cancelación/contexto, pestañas, fallos de actualización, reproducción nueva y una ruta Invoked previa. La entrada por CALCULAR protege doble clic, cambios de baraja y resultados obsoletos sin mover controles: [pruebas del flujo](../tests/universal_deck_entry.cjs), [navegador](../tests/universal_deck_entry_browser.py). [R37](ESTADO_PROYECTO.md) tiene evidencias propias de otro archivo. | Completar las regresiones del programa anterior y las nuevas capacidades sobre el mismo HTML final; medir memoria, tiempo y almacenamiento con barajas representativas. No trasladar automáticamente los 141 grupos de R37 al HTML nuevo. |
| U16 | P1 | Completar los flujos esenciales en navegadores, equipos y tecnologías de asistencia representativos. | **Parcial.** El HTML nuevo tiene evidencia en Chromium gestionado mediante HTTP; hay controles de accesibilidad y un [protocolo manual](PRUEBAS_MANUALES_ACCESIBILIDAD_DISPOSITIVOS_R23.md). C30/C31 no están cerrados. | Probar el archivo nuevo en los navegadores objetivo, apertura local, teléfono/equipo físico y lector de pantalla real. Conservar `NOT_RUN`/`BLOCKED` cuando corresponda; una emulación no es un dispositivo físico. |
| U17 | P1 | Entregar versiones identificables con fuentes, avisos, procedencia y un archivo verificable que el usuario pueda recuperar. | **Parcial.** HTML/recibo con hash, descarga de fuentes, avisos originales y [publicación del canal](universal-validation/native-feed-publication.json). El HTML nuevo no sustituye la publicación estable remota. | Cerrar el empaquetado y la publicación del programa final conservando los avisos y fuentes aplicables y documentando la procedencia de los datos. Esto no introduce una solicitud de permiso adicional ni obliga a detener mejoras locales; tampoco cambia por sí solo la licencia de la aplicación. |

## Orden de cierre por dependencia

1. **Motor de análisis general:** U04–U09. Ya existe horizonte de hasta tres
   turnos propios; faltan campos e historias acreditados, un comienzo rival con
   jugadas y evaluación estratégica adversarial. Ampliar en paralelo el corpus,
   las muestras de manos y las referencias de calidad de las recomendaciones.
2. **Actualización sostenida:** conservar U11–U13, ahora con productor programado
   real y catálogo/reglas coordinados. Ampliar las regresiones y verificar cada
   cambio de productor o fuente; la automatización no certifica todos los efectos.
3. **Formatos completos:** U03 y U14. Cada variante necesita construcción,
   disponibilidad y ejecución compatibles; no basta con extender aliases.
4. **Cierre de la entrega:** U01, U02, U10 y U15–U17 sobre el mismo HTML final.
   Preservar desde ahora el diseño, las reproducciones verificadas y la
   provisionalidad competitiva; no aplazarlos hasta una reescritura final.

## Cómo se declarará terminado

Un criterio sólo se cierra cuando su comportamiento completo y su evidencia
coinciden. Cuando una nueva capacidad afecta a varios criterios, debe actualizar
todos los implicados y el hash del HTML probado. Una corrección documental no se
registra como implementación de un criterio de producto.

El conjunto de formatos está enumerado en el código existente: TCG Advanced,
TCG Traditional, OCG, Master Duel, Duel Links Speed, Duel Links Rush, Rush Duel,
Speed Duel, GOAT y Time Wizard. Las versiones, regiones y contextos admitidos
deben quedar explícitos. Esta enumeración evita que una entrega TCG se etiquete
como cierre de las otras variantes sin pruebas.

El número de checks pasados, archivos Lua, cartas del catálogo o criterios de
esta matriz **no mide porcentaje de esfuerzo restante ni cobertura de todas las
partidas posibles**. No se asigna un porcentaje global por repartir el 100 en
partes iguales: U06 o U14 pueden requerir mucho más trabajo que otro criterio.
El 29/32 histórico corresponde sólo a la lista R37.

Para futuras respuestas de avance se debe informar el estado de esta matriz,
las capacidades nuevas comprobadas, los bloqueos concretos y el HTML que recibe
el usuario. El 100 % de la entrega sólo puede referirse a criterios de aceptación
cerrados para el alcance declarado; no debe convertirse en una afirmación de
optimalidad matemática ilimitada o de verificación de todos los duelos posibles.
