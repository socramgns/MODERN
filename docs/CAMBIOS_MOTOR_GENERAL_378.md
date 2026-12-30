# Motor general 37.8: declaraciones de nombres de carta

**HTML 37.8 construido y verificado en el alcance descrito.** SHA-256
`f8dfa216032be47b42cc38423d74eebadf10fabf15816926d42929fd84cfec57`, build
`5f1e39ab3c7a40374fadbecae9a0404dead636c2a94cc0171e67a7c49457828b`,
32.400.764 bytes. Las 14 suites del HTML completaron 337 comprobaciones sobre
esos mismos bytes: [validación conjunta](universal-validation/378/artifact-validation.json).
La entrega anterior 37.7 conserva sus pruebas por su propio hash; no se
transfieren a este archivo.

**HTML publicado en la rama de desarrollo y descarga HTTPS verificada.**
[Archivo inmutable 37.8](https://raw.githubusercontent.com/socramgns/MODERN/c6679c1686b37a356f197e192a21a4c4d6f67bc9/Analizador_YuGiOh.html); HTTP 200, 32.400.764 bytes y SHA-256
idéntico al HTML probado: [recibo de descarga](universal-validation/378/remote-html-download.json).
La publicación estable anterior permanece identificada por su propio hash.

La [auditoría EDOPro](AUDITORIA_UNIVERSAL_EDOPRO.md) conserva sus hallazgos y
evidencias sobre 37.7 sin reescribirse. Este documento registra la reparación
posterior del contrato de `ANNOUNCE_CARD` y sus límites. EDOPro es la referencia
técnica de ejecución; sus fuentes comunitarias no sustituyen la disponibilidad
oficial fechada ni los criterios estratégicos del analizador.

## Cambio implementado en las fuentes

El enumerador recibía números donde la evaluación de una declaración necesita
objetos completos. La nueva función
`prepareAnnouncementOptions(cardDataMap, sdk)` prepara esa información de forma
diferida. La búsqueda general, el árbol adversarial y la evaluación de políticas
la obtienen del mapa y SDK activos, conservando el binding de cada ejecución.

El adaptador normaliza código, tipo, atributo y alias como enteros sin signo de
32 bits; raza como entero de 64 bits mediante `BigInt`, incluidos los valores
de origen en cadenas; y códigos de arquetipo como enteros de 16 bits. Para los
programas cuya equivalencia se puede justificar, usa `cardMatchesOpcode` del
SDK fijado antes de aplicar el límite de respuestas. Cada registro examinado
consume trabajo: un filtro no puede eludir el presupuesto recorriendo candidatos
que luego rechace. Un universo truncado permanece incompleto.

La aritmética con signo, las transformaciones de bits, `GETSETCARD`, operadores
desconocidos y los operandos de `ISCODE`/`ISSETCARD` fuera del rango justificable
siguen dando `UNKNOWN`. Se retiran las respuestas en esos casos para no publicar
una enumeración falsamente completa. El core vuelve a validar las respuestas.

Fuentes: [enumerador](../src/app/universal-core-decisions.js),
[búsqueda](../src/app/universal-core-search.js),
[adversarial](../src/app/universal-core-adversarial.js) y
[políticas](../src/app/universal-observable-policy.js).

## Evidencia de la reparación

La prueba focalizada del [enumerador](../tests/universal_core_decisions.cjs)
reúne 30 grupos aprobados. Once grupos nuevos o reformulados fallaban con el
enumerador anterior y pasan con la reparación. Esto acredita el contrato y sus
límites modelados; no ejecuta todas las declaraciones posibles del juego.

La [prueba nativa específica](../tests/universal_announce_card_native.mjs)
ejecutó tres casos y nueve motores nuevos con barajas físicas de 40+40 cartas:

1. El escenario de control ofrece la activación rival de Upstart Goblin con
   manos, órdenes y semilla declarados.
2. Prohibition declara Upstart Goblin, produce el `CARD_HINT` nativo y evita que
   esa copia rival se active mientras permanece en la mano. Se comprueba el
   escenario de control para atribuir el cambio al efecto.
3. Lullaby of Obedience paga 2.000 LP, filtra nombres de monstruos que no sean
   del Extra Deck y mueve realmente Blue-Eyes White Dragon del Deck rival a la
   mano propia. La historia se ejecuta otra vez.

El prefijo de cada declaración se captura en la pausa nativa real del mensaje
142 mediante el contrato de historias, antes de responder. No se recorta una
transcripción posterior para fabricar ese estado.

Las 24 suites de modelos y las 14 suites nativas terminaron con éxito sobre
sus dependencias registradas, sin cambios durante su ejecución. Esa época no
afirma que las pruebas de navegador posteriores conservaran sus mismos bytes.
Las nativas reúnen 95 comprobaciones,
incluidas las tres nuevas. Los modelos comunicaron 446 grupos; dos suites no
publican contador estructurado, por lo que 446 no es el total completo de los
modelos. Estos números tampoco miden cobertura universal.

La nueva [prueba de declaraciones del HTML](universal-validation/378/announce-browser-report.json) terminó con 24
comprobaciones. Reconstruye mediante el importador real las pausas anteriores
al mensaje 142, encuentra continuaciones nuevas y exige otras ejecuciones
nativas antes de mostrar sus reproducciones. El core, la búsqueda, el importador
y el reproductor no se sustituyen por respuestas modeladas. La adaptación
explícita del encabezado de SDK entre la historia Node y el navegador exige
validar otra vez toda la historia; no se toma como identidad binaria entre SDK.

El [informe fuente](universal-validation/378/integration378-source-report.json)
conserva la época de ejecución y los hashes efectivos. Las 13 suites anteriores
del HTML se ejecutaron de nuevo y pasaron sobre este mismo hash; junto a la nueva
suite suman 14 y 337 comprobaciones. La [interfaz controlada](universal-validation/378/ui-fixtures378-report.json)
conserva sus 15 comprobaciones por separado. No se suma como ejecución nativa.

Durante la regresión de manos se corrigió una exigencia de la prueba: repetir
semilla debe conservar las órdenes físicas, pero no garantiza redescubrir una
línea dentro del presupuesto. La primera tanda mantiene el requisito positivo
de encontrar y reproducir líneas; la repetición verifica órdenes, límites,
ausencia de errores y ausencia de vídeos artificiales cuando no encuentra una
línea. Este ajuste de la prueba no cambia el HTML ni sus 31 módulos. El contrato, los hashes y los intentos anteriores quedan
registrados por separado en su [procedencia](universal-validation/378/samples-contract378-provenance.json).

## Canal y fuentes incorporadas

La referencia de construcción congelada es
[37.8/1007](universal-validation/native-feed-build-reference-378.json), commit
`ca66a0dcfe4be651e391f358e6ceea264f0a0eab`. Es el paquete compatible conocido al
construir, **no** una sustitución de los datos iniciales incorporados en el HTML.
La prueba HTTPS de 37.7 sobre 1007 sigue perteneciendo a aquel hash.
37.8 instaló después **1009**, commit `23c41b70710b0f9c58aa293cf0856eaffc3f1dd0`,
y pasó 21 comprobaciones con proveedor, TLS y core reales:
[informe](universal-validation/378/rules-live-report.json),
[publicación](universal-validation/native-feed-378-publication.json). El productor
y los cinco casos del gate consumidor siguen sin cambios; esos casos no
certifican las declaraciones de todas las cartas del paquete.

El binario WASM, el loader y los SDK browser/Node permanecen fijados a los bytes
anteriores. Esta reparación cambia el adaptador de decisiones y sus consumidores;
no aplica el commit posterior `e7f3e9b461c09c1aca63a291883bb33ac21d6f58` del core.
El HTML incorpora 31 módulos y 287 archivos de fuentes, SHA-256
`a23739f33a5c60fef34fcfd99eca111157caa7c6987cba2b4cda6cd4ce6baa4c`.
La [verificación del binding](universal-validation/378/integration378-html-source-binding.json)
vincula fuentes, recibo y HTML final.

## Límites que siguen abiertos

- Un universo técnico de nombres no es el pool de construcción de un formato.
  La fuente activa contiene datos no oficiales y secundarios; filtrar opcodes
  no certifica disponibilidad oficial por fecha, región o plataforma.
- Los casos Prohibition y Lullaby no prueban todas las cartas de declaración.
  La cobertura general de efectos, costes, cadenas y decisiones sigue parcial.
- La reparación no elige el mejor nombre a declarar. La agrupación visual de
  resultados puede reunir nombres distintos que produzcan el mismo campo
  consultado. Hace falta comparar utilidad y diversidad de las recomendaciones.
- Las políticas propias fijas conservan siete clases de decisión; el mensaje
  142 propio sigue sin política admitida. Mejorar el enumerador general y rival
  no implementa síntesis de políticas ni decisiones propias universales.
- Persisten la consulta individual incompleta de materiales Xyz, los formatos
  y contextos pendientes y la búsqueda acotada. Hasta cinco líneas descubiertas
  y reproducidas no equivalen a las cinco mejores jugadas posibles.

La [evaluación de viabilidad](universal-validation/378/core-build-feasibility.md)
de una compilación nueva identificó Emscripten
4.0.9 y herramientas de esa cadena ausentes, además de versiones de Node/pnpm
distintas de las fijadas por el wrapper. No se instaló ni compiló un core nuevo.
Una actualización posterior exige un árbol de fuentes coherente y recibos del
WASM, loader y SDK; otro canal compatible y una migración de almacenamiento e
historias que preserve el HTML anterior. No basta reemplazar el manifiesto del
canal actual.

El [objetivo completo](OBJETIVO_UNIVERSAL.md) conserva 17 criterios: cinco
demostrados sólo en su alcance declarado y doce parciales. Estos recuentos no
son un porcentaje de cobertura, trabajo o tiempo restante. La puntuación
competitiva permanece **provisional** por decisión del usuario. Se conservan
Alpha1285, los controles secundarios cerrados y los contenedores de vídeos.
