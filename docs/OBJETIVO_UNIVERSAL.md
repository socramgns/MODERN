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

La evidencia de esta auditoría corresponde al HTML de desarrollo con SHA-256
`a9db5092923577bdb6e41d921779ebf00e02551f214b7b3d75bc117711320b70`.
Las mejoras posteriores deben aportar sus propias evidencias sobre el archivo
final; no heredan automáticamente la validación de este hash.

## Matriz de aceptación global

| ID | Prioridad | Criterio de aceptación del producto completo | Estado y evidencia actual | Qué falta para cerrarlo |
| --- | --- | --- | --- | --- |
| U01 | P0 | Entregar un solo HTML, con motor y datos iniciales incorporados, que pueda descargarse y abrirse de la forma anunciada. | **Parcial.** El archivo de desarrollo y su recibo existen. El navegador carga y ejecuta el motor sin red externa mediante HTTP local: [informe del HTML](universal-validation/html-browser-report.json), [constructor](../tools/build_universal_html.py). | Verificar el archivo final descargado mediante apertura directa en los navegadores admitidos; `fileModeVerified:false` permanece en las pruebas actuales. Registrar restricciones de almacenamiento o navegador y una alternativa de apertura comprobada cuando proceda. |
| U02 | P0 | Conservar la disposición Alpha1285 y mostrar las reproducciones necesarias sin mover los objetos originales. | **Demostrado en el alcance medido.** Geometría de los puntos de control a 1366 y 390 píxeles, paneles nuevos cerrados y vídeos en los contenedores originales: [informe del HTML](universal-validation/html-browser-report.json), [reproductor](../src/app/reference-view.js). | Mantener esas comprobaciones en cada nuevo HTML y extenderlas si se incorpora una vista nueva. No reinterpretar los puntos de control como igualdad de todos los píxeles ni prueba en un teléfono físico. |
| U03 | P0 | Importar o crear una baraja conservando cartas físicas, cantidades, zonas y contexto, sin sustituir silenciosamente identidades dudosas. | **Parcial.** El importador existente funciona en el HTML probado; los escenarios nativos verifican copias, aliases, Main/Extra/Side, mano de cinco y orden restante exacto: [mapeador](../src/app/universal-core-scenario.js), [pruebas](../tests/universal_core_scenario.cjs), [revisión de identidades](../src/app/deck-identity-review.js). | Resolver o señalar identidades que impiden ejecutar la baraja y completar los límites/zonas de los otros formatos. Un nombre coincidente no constituye un mapeo de passcode. |
| U04 | P0 | Ejecutar los efectos de las cartas admitidas con sus costes, objetivos, restricciones, cadenas y límites, o explicar explícitamente el hueco. | **Parcial.** Core WASM y CardScripts incorporados; pruebas nativas de robo/LP, Xyz, ordenación y Ash: [pruebas nativas](../tests/universal_core_native.mjs), [perspectiva y rival](universal-validation/perspective-native-report.json), [runtime](../src/app/universal-core-runtime.js). | Corpus versionado de interacciones y barajas que cubra los mecanismos pretendidos, errores de script y regresiones de fuentes nuevas. Los 24.575 registros y 23.060 Lua no equivalen a efectos verificados. Mantener explícita la limitación de consulta individual de materiales Xyz. |
| U05 | P0 | Analizar el comienzo primero y segundo contra una situación rival legal y declarada. | **Parcial.** Perspectivas 0/1, robo real de la sexta carta y rival importado con mano/orden completos; el turno rival previo sigue una política de pase: [informe de turnos](universal-validation/turn-browser-report.json), [mapeador](../src/app/universal-core-scenario.js). | Generar o aceptar mediante una historia verificable un primer turno rival con jugadas reales. No presentar el campo vacío de práctica o un rival que pasa como una defensa representativa. |
| U06 | P0 | Analizar campos previos e historiales relevantes sin inventar invocaciones, usos o restricciones. | **Pendiente en el motor general.** `setup` y `duelMode` se rechazan explícitamente en [scenario.create](../src/app/universal-core-scenario.js). Los procedimientos finitos del motor anterior no cierran este criterio para cualquier baraja. | Definir y ejecutar una reconstrucción nativa comprobable desde el inicio o desde un estado cuya historia pueda acreditarse; conservar usos, invocaciones, efectos pendientes y orden de las zonas. |
| U07 | P0 | Explorar continuaciones de varios turnos con robo, fases y efectos que sobreviven al turno. | **Pendiente en el motor general.** [Búsqueda](../src/app/universal-core-search.js) termina tras el primer turno propio; el alcance declara `firstOwnTurnOnly:true`. | Horizonte configurable y verificado de varios turnos; tratar efectos programados, recursos, decisiones rivales y condiciones de finalización. Una búsqueda en el motor anterior no demuestra este alcance nativo. |
| U08 | P0 | Evaluar las respuestas del rival sin atribuir información oculta ni convertir una respuesta favorable en garantía de éxito. | **Parcial.** `explore-declared` explora respuestas nativas de un rival totalmente declarado, incluidos coste y negación de Ash; los resultados son condicionados: [informe nativo](universal-validation/perspective-native-report.json), [búsqueda](../src/app/universal-core-search.js). | Análisis adversarial y objetivos explícitos frente a varias respuestas; política de información oculta y muestras justificadas. Mantener el resultado condicionado si no se ha demostrado robustez. |
| U09 | P0 | Recomendar hasta cinco jugadas distintas y útiles según un objetivo declarado y comparar su calidad con referencias. | **Parcial.** Búsqueda con presupuestos, prioridades de recursos/daño, eliminación de repeticiones de presentación y nueva ejecución de cada línea: [búsqueda](../src/app/universal-core-search.js), [informe del HTML](universal-validation/html-browser-report.json). | Corpus de barajas diversas y referencias de calidad, objetivos adicionales cuando sean necesarios y presupuestos adecuados al uso. Comparar con enumeración completa en escenarios pequeños conocidos. La clasificación actual sólo ordena las líneas descubiertas; no demuestra las cinco mejores globales. Si sólo hay dos líneas válidas, mostrar dos. |
| U10 | P0 | Mostrar cada jugada como una reproducción visual fiel, actual y verificable. | **Demostrado para los escenarios probados.** Se vuelve a ejecutar cada línea, se rechaza una traza alterada, se muestra la perspectiva correcta y se descartan vídeos al cambiar mano, baraja, reglas o política rival: [informe del HTML](universal-validation/html-browser-report.json), [informe de turnos](universal-validation/turn-browser-report.json), [reproductor](../src/app/reference-view.js). | Conservar esta garantía al ampliar U05–U09; añadir las nuevas acciones y eventos a las comprobaciones de fotogramas y leyendas. Un campo final sin historia no sustituye la reproducción. |
| U11 | P0 | Descargar, comprobar e instalar datos y efectos compatibles automáticamente, con recuperación segura ante fallos. | **Demostrado para el canal y core fijados.** Canal real publicado, tres pruebas nativas y tres reproducciones antes de activarlo, persistencia, restauración y reversión: [informe HTTPS real](universal-validation/rules-live-report.json), [pruebas de fallos](universal-validation/rules-browser-report.json), [canal](NATIVE_RULES_FEED.md). | Mantener la compatibilidad y regresiones de cada paquete. El temporizador necesita HTML abierto, opción activada, conexión y ausencia de análisis; no es una tarea ejecutándose con el HTML cerrado. Cambiar core/SDK requiere otro HTML. |
| U12 | P0 | Detectar cambios upstream, producir un paquete compatible, validarlo y mantener publicado el canal sin preparar cada revisión manualmente. | **Parcial: cadena implementada y ejecutada realmente.** Obtención inmutable, generación determinista, secuencia sin incrementos vacíos, tres regresiones nativas y tres reproducciones, publicación normal y preservación del otro canal: [herramientas y workflow](AUTOMATIZACION_REGLAS_NATIVAS.md), [publicación real 1001](universal-validation/native-feed-1001-publication.json), [20 comprobaciones en el HTML actualizado](universal-validation/rules-live-1001-report.json). | Integrar el workflow en la rama predeterminada y acreditar ejecución programada y conservación del canal ante fallos. El YAML preparado no constituye una tarea activa; ampliar el corpus de regresiones y mantenimiento de las fuentes. |
| U13 | P0 | Mantener coherencia entre el catálogo usado para elegir cartas, los datos estructurales del core y los scripts activos. | **Parcial.** Hay bindings y huellas separados, invalidación de resultados y actualización atómica del par datos/Lua: [backend](../src/app/universal-backend.js), [actualizador](../src/app/universal-rules-updater.js). | Coordinar versiones de catálogo y motor, altas de cartas e identidades; comprobar una carta nueva en el flujo completo selección/importación → ejecución → reproducción. Actualizar texto o imagen no implementa un efecto. |
| U14 | P0 | Admitir realmente las reglas, listas, pools y particularidades de los formatos que ofrece la aplicación. | **Parcial.** Existen políticas de construcción y contextos para diez variantes en [formats.js](../src/app/formats.js), pero el motor general anuncia y acepta únicamente TCG moderno. [C29 y datos R37](REVISION_DATOS_FORMATOS_R37.md) sigue abierto. | Reglas y disponibilidad fechadas por formato/región/plataforma; Skills, desbloqueos, Legend y reglas históricas donde correspondan; escenarios nativos de cada variante. Mostrar un botón, importar un dossier o validar tamaños no demuestra simulación de ese formato. |
| U15 | P1 | Mantener las funciones existentes y una ejecución fiable en el HTML final: cancelar, cambiar contexto, recuperar datos y manejar errores sin resultados obsoletos. | **Parcial en el producto completo.** Hay pruebas de cancelación/contexto, pestañas, fallos de actualización, reproducción nueva y una ruta Invoked previa en los informes de este HTML. [R37](ESTADO_PROYECTO.md) tiene evidencias propias, de otro archivo. | Integrar las regresiones necesarias del programa anterior y nuevas capacidades en la verificación del HTML final; medir memoria, tiempo y capacidad del almacenamiento con barajas representativas. No trasladar automáticamente los 141 grupos de R37 al HTML nuevo. |
| U16 | P1 | Completar los flujos esenciales en navegadores, equipos y tecnologías de asistencia representativos. | **Parcial.** El HTML nuevo tiene evidencia en Chromium gestionado mediante HTTP; hay controles de accesibilidad y un [protocolo manual](PRUEBAS_MANUALES_ACCESIBILIDAD_DISPOSITIVOS_R23.md). C30/C31 no están cerrados. | Probar el archivo nuevo en los navegadores objetivo, apertura local, teléfono/equipo físico y lector de pantalla real. Conservar `NOT_RUN`/`BLOCKED` cuando corresponda; una emulación no es un dispositivo físico. |
| U17 | P1 | Entregar versiones identificables con fuentes, avisos, procedencia y un archivo verificable que el usuario pueda recuperar. | **Parcial.** HTML/recibo con hash, descarga de fuentes, avisos originales y [publicación del canal](universal-validation/native-feed-publication.json). El HTML nuevo no sustituye la publicación estable remota. | Cerrar el empaquetado y la publicación del programa final conservando los avisos y fuentes aplicables y documentando la procedencia de los datos. Esto no introduce una solicitud de permiso adicional ni obliga a detener mejoras locales; tampoco cambia por sí solo la licencia de la aplicación. |

## Orden de cierre por dependencia

1. **Actualización sostenida:** U12 y U13. El consumidor real ya funciona; falta
   que reciba revisiones nuevas producidas y verificadas de forma mantenible.
2. **Motor de análisis general:** U04–U09. Ampliar escenarios, historia y horizonte
   antes de presentar resultados como universales; ampliar en paralelo el corpus
   y la evaluación de recomendaciones.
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
