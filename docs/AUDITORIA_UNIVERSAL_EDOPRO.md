# Qué falta para cerrar el analizador universal usando EDOPro

Consulta de fuentes: **30 de diciembre de 2026, UTC**. Archivo evaluado: **37.7**,
SHA-256 `8e837cca5a04d3a5834a4aa1e6150b9521e851cf7bad6bafd1a5754ca70cbc46`.

La base funcional está verificada: un HTML, disposición Alpha1285, ejecución
nativa, hasta cinco reproducciones, historias y actualización coordinada de
catálogo/datos/Lua. Las 313 comprobaciones de 13 suites identifican ese archivo.
El cierre universal sigue siendo parcial. Esta auditoría añade revisión de
código y consultas de fuentes primarias; no añade pruebas nativas completas ni
convierte esos recuentos en un porcentaje de cobertura del juego.

**El trabajo principal pendiente está en el adaptador, el planificador y los
contextos de formato que rodean al core.** No hace falta reimplementar a mano
todos los efectos por arquetipo: corresponde al core y a CardScripts resolverlos.

## 1. Función de EDOPro y jerarquía de fuentes

EDOPro será la referencia técnica principal para legalidad de acciones, costes,
objetivos, cadenas, restricciones y ejecución de efectos. Su arquitectura separa
cliente, núcleo, scripts de cartas, bases de datos y bot. Esa separación también
debe mantenerse en el analizador:

| Componente o duda | Referencia principal | Trabajo propio necesario |
| --- | --- | --- |
| Qué acciones y respuestas son legales y cómo resuelven | [Core de EDOPro](https://github.com/edo9300/ygopro-core) y [CardScripts](https://github.com/ProjectIgnis/CardScripts), con versiones compatibles fijadas | Adaptar íntegramente el protocolo al navegador y comprobar cada respuesta y reproducción. |
| Datos estructurales y passcodes técnicos | [BabelCDB](https://github.com/ProjectIgnis/BabelCDB), con procedencia por base | Conservar identidades físicas, aliases y diferencias de fuentes; relacionar CID, impresión y passcode cuando exista evidencia. |
| Texto, erratas, cartas permitidas, listas y reglas de evento/plataforma | Documentación y bases oficiales de Konami de la región, plataforma y fecha correspondientes | Capturar snapshots completos y aplicables; resolver discrepancias documentadas con el comportamiento del simulador. |
| Qué jugadas conviene explorar y cómo compararlas | Planificador del analizador; referencias nativas, humanas o bots con alcance conocido | Descubrir líneas útiles, valorar tableros, tratar información oculta y medir calidad y tiempo. |
| Qué muestran los vídeos | Historial y estados producidos por la nueva ejecución nativa | Representar los cambios relevantes sin mover el diseño ni revelar información privada no disponible. |

El [repositorio principal del cliente](https://github.com/edo9300/edopro) está
activo. El [espejo ProjectIgnis/EDOPro](https://github.com/ProjectIgnis/EDOPro)
está archivado y remite al principal. EDOPro es una implementación comunitaria;
una discrepancia con la fuente oficial exige documentar el contexto y crear una
regresión, no declarar automáticamente que cualquiera de las dos coincide.

[WindBot](https://github.com/ProjectIgnis/windbot) es un componente separado. Su
documentación describe ejecutores preparados por baraja; no proporciona por sí
solo un solucionador universal de las cinco mejores jugadas de cualquier deck.

## 2. Fijar una referencia EDOPro coherente

El HTML usa `ocgcore-wasm 0.1.7`, con wrapper `70003ac4…`, core `1e3bcfd9…`,
API 11.0 y parches locales del SDK. No ejecuta el cliente de escritorio EDOPro.
Las fuentes consultadas distinguen estas versiones:

| Referencia fuente observada | Cliente / wrapper | Core fijado | Relación con nuestro core |
| --- | --- | --- | --- |
| Release GitHub 41.0.0–41.0.2 Bagooska, tag 41.0.0 | `990fa122…` | `158aebe7…` | Nuestro core tiene 105 commits posteriores. |
| HEAD del cliente EDOPro consultado | `ea21c527…` | `e09e644d…` | Nuestro core tiene 17 commits posteriores. |
| Wrapper utilizado por nuestro HTML | `70003ac4…` | `1e3bcfd9…` | Es la fuente identificada por el recibo del WASM. |
| HEAD del repositorio del core consultado | — | `e7f3e9b4…` | Tiene un commit posterior al nuestro. |

Los headers consultados conservan API 11.0. Esto no prueba equivalencia de
comportamiento ni identifica la DLL que pudiera haber actualizado una instalación
real de escritorio. No se descargaron ni ejecutaron esos binarios en esta
auditoría. Las comparaciones y gitlinks son evidencia de las **fuentes**.

El commit posterior
[`e7f3e9b4…`](https://github.com/edo9300/ygopro-core/commit/e7f3e9b461c09c1aca63a291883bb33ac21d6f58)
corrige una condición en `is_player_can_discard_deck_as_cost` relacionada con
enviar cartas del Deck como coste cuando su destino se reemplaza por destierro.
Actualizar CardScripts no incorpora esa corrección binaria.

Para cerrar este bloque hay que seleccionar una combinación explícita de core,
Lua, SDK, CardScripts y CDB, reproducir su construcción WASM y compararla con una
ejecución nativa de referencia. La corrección posterior necesita una regresión
específica antes de incorporarse. Cambiar sólo el nombre de versión o mezclar
los HEAD de varios repositorios no acredita compatibilidad.

## 3. Bloqueos concretos del adaptador y la búsqueda

| Prioridad | Hallazgo actual | Condición verificable de cierre |
| --- | --- | --- |
| P0 | **`ANNOUNCE_CARD` desconectado.** Los tres planificadores pasan un pool de números; el enumerador espera objetos con `code`. Una llamada pura al enumerador devuelve `UNSUPPORTED_PROMPT` con el formato que usan los buscadores. | Unificar contrato, tipos y metadatos; filtrar con semántica compatible con EDOPro; ejecutar efectos reales de declaración y sus reproducciones desde el flujo principal. |
| P0 | **Filtros de declaraciones.** El enumerador no aplica por sí mismo los opcodes de la declaración; el SDK contiene `cardMatchesOpcode` y necesita información de tipo, raza, atributo, setcodes y alias correctamente normalizada. | Contrastar filtros y aliases contra el core; probar raza de 64 bits, tokens, cartas prohibidas por el filtro y opciones fuera del primer bloque de candidatos. Mantener cobertura incompleta cuando se trunque. |
| P0 | **Política propia limitada.** El enumerador general registra 21 tipos de selección, pero la política observable propia sólo admite 7. Selecciones propias de cartas, costes, objetivos, tributos, sumas, contadores, ordenación y declaraciones pueden terminar en `UNKNOWN`. | Representar esas decisiones mediante información observable y referencias inequívocas, y probar su compilación/evaluación con efectos nativos concretos. |
| P0 | **Materiales Xyz.** La consulta expone códigos ordenados del huésped, con detalles individuales marcados como no disponibles. | Obtener o reconstruir una representación fiable de propiedad y movimientos de materiales, cotejada con el core/cliente elegido; probar adjuntar, desacoplar y efectos relacionados sin inventar UIDs o estados. |
| P0 | **Las cinco mejores.** Los objetivos actuales comparan resultado nativo, cartas en mano/campo, ATK, LP y daño. No valoran directamente negaciones, protección, bloqueos ni seguimiento. | Definir objetivos estratégicos medibles y referencias por baraja; demostrar que la búsqueda descubre las líneas de referencia y recomienda alternativas útiles y distintas. |
| P0 | **Respuesta rival.** El minimax exige manos/órdenes declarados y un turno propio; las políticas observables comparan hasta 5 tablas fijas sin memoria en hasta 10 alternativas declaradas. | Generar políticas desde la baraja, incorporar memoria de revelaciones y conocimiento, ampliar decisiones/horizontes y justificar los escenarios rivales. |
| P1 | **Rendimiento.** Cada nodo vuelve a crear un duelo y reproduce su prefijo. El caso Rush medido encontró tres continuaciones con 120 segundos y ninguna con 60. | Medir calidad y tiempos mediana/p95 en un corpus y dispositivos definidos. Optimizar sin confundir consultas iguales con estados Lua/RNG/usos equivalentes. |
| P1 | **Historias y turnos.** Historias de hasta 256 respuestas/8 MiB; 1–3 turnos propios en búsqueda normal y uno en los modos adversariales. | Probar longitudes y horizontes representativos, efectos diferidos y turnos especiales. Los límites documentados pueden conservarse; quitarlos no demuestra universalidad. |

El fallo de contrato de la entrega 37.7 está presente en las rutas de
[búsqueda](https://github.com/socramgns/MODERN/blob/713ff0b6edab315b4fbd902be376ea8e5abda6cf/src/app/universal-core-search.js#L89),
[adversarial](https://github.com/socramgns/MODERN/blob/713ff0b6edab315b4fbd902be376ea8e5abda6cf/src/app/universal-core-adversarial.js#L101) y
[políticas](https://github.com/socramgns/MODERN/blob/713ff0b6edab315b4fbd902be376ea8e5abda6cf/src/app/universal-observable-policy.js#L143), frente a
[decisiones](https://github.com/socramgns/MODERN/blob/713ff0b6edab315b4fbd902be376ea8e5abda6cf/src/app/universal-core-decisions.js#L378).
La auditoría encontró llamadas a `Duel.AnnounceCard` en los scripts fijados de
**Prohibition, Question, Lullaby of Obedience y Mind Crush**, también en el
paquete real 1007. La reproducción realizada es de contrato del enumerador;
todavía no es una reproducción nativa completa de esas cartas.

No basta con envolver números en `{code}`: quedan los filtros, los tipos de
datos y el recorrido de un espacio de decenas de miles de candidatos. El límite
de candidatos debe producir incertidumbre explícita, no una falsa enumeración
completa ni una certificación de la mejor declaración posible.

El universo técnico completo contiene fuentes distintas de la primaria. El
predicado del core comprueba opcodes, aliases y tokens; no comprueba por sí solo
disponibilidad oficial de nombres por plataforma, región o fecha. El universo de
nombres declarables debe definirse con su contexto y no confundirse sin evidencia
con la lista de cartas permitidas para construir la baraja.

Queda además revisar la diversidad de presentación: dos nombres declarados pueden
dejar la misma consulta de campo y el criterio actual puede agruparlos para
mostrar un solo resultado. Probar la legalidad de una declaración no acredita que
el ranking o el visor conserven las mejores declaraciones estratégicamente distintas.

## 4. Formatos: los diez del programa y el alcance oficial adicional

| Formato que ofrece la aplicación | Situación nativa general en 37.7 | Qué falta para una aceptación completa |
| --- | --- | --- |
| TCG Advanced | Ejecución técnica implementada | Disponibilidad regional fechada, mayor corpus de decisiones/efectos y calidad de recomendaciones. |
| TCG Traditional | Ejecución técnica y derivación de restricciones implementadas | Snapshots oficiales aplicables, corpus más amplio y el resto de la aceptación general. |
| OCG | Ejecución técnica diferenciada implementada | Datos oficiales fechados y cobertura amplia de interacciones y recomendaciones. |
| Speed Duel | Ejecución técnica **sin Skills** | Skills, impresiones Speed elegidas, evento, región, pool y restricciones completos. |
| Rush Duel | Ejecución técnica, relleno, zonas y Legend | Snapshots oficiales y cobertura de mecánicas/efectos de la modalidad; no extrapolar los casos probados a todas las cartas. |
| Master Duel | Sin ejecución nativa general completa en el adaptador | Construcción, pool, restricciones y reglas/eventos de la plataforma, con fechas. |
| Duel Links Speed | Sin ejecución nativa general completa | Skills, desbloqueos, límites de grupos compartidos, pool y reglas/eventos de la plataforma. |
| Duel Links Rush | Sin ejecución nativa general completa | Reglas y límites propios de la plataforma, Skills, pool y eventos. No asumir que equivalen al Rush físico. |
| GOAT | Sin ejecución nativa general completa | Era concreta, reglas, textos/erratas, pool y lista histórica compatibles. |
| Time Wizard | Sin ejecución nativa general completa | Contexto del evento y combinación coherente de pool, lista, reglas y textos de la era. |

Las fuentes oficiales consultadas muestran además modalidades que no están en
esas diez opciones:

- **[Genesys](https://www.yugioh-card.com/en/genesys/):** construcción por puntos,
  con suma de Main, Extra y Side y límite del evento; excluye Link/Pendulum y
  usa el campo original, sin zonas de Monstruos Extra ni zonas Pendulum.
  Necesita snapshots de puntos y una política de
  construcción específica, además de identidades y fechas.
- **[Common Charity](https://www.yugioh-card.com/en/play/alternate_format_tournaments/common-charity/):**
  exige la impresión Common utilizada. Un passcode/YDK o la existencia de otra
  reimpresión Common no conserva por sí solo esa evidencia.
- **[Heart of the Underdog](https://www.yugioh-card.com/en/play/alternate_format_tournaments/heart-of-the-underdog/):**
  necesita la lista de restricciones del organizador OTS y su contexto.
- **[Time Travel](https://www.yugioh-card.com/en/play/alternate_format_tournaments/time-travel/):**
  combina pool/lista de la era con texto y mecánicas actuales, pero conserva el
  robo de primer turno y la disposición de campo correspondientes a la era.
  No puede representarse con un solo `historicalDate` o como alias indiscriminado
  de Time Wizard.
- **[Tag Dueling](https://www.yugioh-card.com/en/play/tagduel/):** necesita equipos,
  turnos, información y reglas compartidas; exige un alcance de ejecución distinto
  al análisis actual de dos jugadores.
- **[Deck Master](https://www.yugioh-card.com/en/play/alternate_format_tournaments/deck-master/):**
  su página oficial respondió correctamente, aunque no aparece enlazada en el
  índice de formatos alternativos capturado. Tiene roles/efectos y una condición
  especial de derrota. La respuesta HTTP no prueba por sí sola su vigencia para
  un torneo determinado; debe decidirse y documentarse su inclusión.

Por tanto, **cerrar las diez opciones actuales y cubrir todas las modalidades
oficiales consultadas son alcances diferentes**. Para un 100 % defendible hay que
fijar lista de formatos, fechas, regiones, plataformas y contextos aceptados.
La aplicación debe mostrar con precisión el alcance de cada modalidad.

## 5. Datos y actualización sostenida

La actualización funciona en el canal probado: catálogo, datos del core y Lua
se instalan juntos, conservan recuperación y reversión y se probaron contra el
paquete 1007 mediante HTTPS real. El productor programado también está publicado.

Queda completar lo siguiente:

1. **Datos de construcción versionados:** listas, pools, impresiones/rareza,
   región, plataforma, fecha de disponibilidad, Skills/desbloqueos, Legend y
   reglas de evento. Las etiquetas técnicas de BabelCDB no son inventarios
   oficiales completos por fecha.
2. **Reglas históricas separadas:** pool, lista, reglas de duelo, disposición,
   texto/errata y excepciones de evento deben ser dimensiones explícitas.
3. **Actualización de core/SDK:** el canal actual actualiza datos/Lua; un cambio
   binario requiere otro HTML. Hace falta construcción reproducible y una
   migración de versión compatible, probada con restauración de datos.
4. **Regresiones del productor:** sus tres casos genéricos y cuatro de perspectiva
   no incluyen automáticamente las pruebas nuevas de Speed/Rush/políticas. El
   consumidor añade dos OCG a los tres genéricos. El corpus suplementario de
   Spark/Spirit/Melody no se convirtió en un gate de publicación.
5. **Instalación comprensible:** se puede conservar la distribución de un único
   HTML. Debe quedar claro cuándo se instalan datos, cuándo se descarga una
   versión completa y cómo se conservan barajas e historias. El navegador instala
   mientras el archivo está abierto y permitido; el productor de GitHub puede
   trabajar con él cerrado.

## 6. Cinco vídeos y calidad del analizador completo

La reproducción interactiva existente vuelve a ejecutar las líneas y muestra
pasos, cartas, materiales básicos y LP. Falta representar de forma accesible
estados relevantes como valores actuales, contadores, modificaciones y cadena,
sin alterar la geometría Alpha1285. Un archivo MP4 descargable sería una función
adicional; no se presupone como requisito para reconocer el visor actual.

Para recomendar las cinco jugadas hacen falta objetivos explícitos —por ejemplo
tablero de primer turno, romper un campo, daño/OTK o recursos del siguiente turno—
y un corpus de barajas y situaciones con líneas de referencia. Debe comprobarse
que el buscador **las descubre**, además de demostrar que un procedimiento
preseleccionado se ejecuta legalmente. EDOPro aporta la ejecución de reglas; no
otorga automáticamente valor estratégico a un tablero o a una secuencia.

La selección admite hasta cinco alternativas útiles verificadas. Si sólo se
verifican tres, el producto debe mostrar tres y conservar la incertidumbre. Las
muestras sin resolución por presupuesto no prueban incapacidad de la baraja.

Si el producto ofrece porcentajes de consistencia, deben definirse distribución,
muestreo, incertidumbre y tratamiento de búsquedas no resueltas. Las tandas
actuales con semilla conservan cartas físicas, pero no demuestran una estimación
de toda la distribución. La puntuación competitiva continúa provisional por la
decisión ya aceptada; no se exige obtener resultados de torneo para avanzar.

## 7. Cierre de entrega y orden de trabajo

La apertura directa del HTML 37.7 sigue sin acreditarse en esta ejecución: el
navegador gestionado bloquea `file://`. Las pruebas HTTP local son válidas dentro
de ese alcance. Faltan el archivo final en navegadores objetivo, equipos físicos,
lector de pantalla y mediciones de recursos/rendimiento. Los resultados de R37
o un viewport emulado no se transfieren a este archivo como si fueran esas pruebas.

El orden recomendado es:

1. Registrar el alcance de formatos y una versión técnica EDOPro de referencia.
2. Corregir los contratos de selección y filtros, empezando por `ANNOUNCE_CARD`,
   y añadir regresiones nativas completas de esas rutas.
3. Verificar construcción y paridad del bundle core/SDK, incluido el cambio de
   coste detectado y las consultas de materiales.
4. Ampliar decisiones de políticas, búsqueda y valoración estratégica con un
   corpus que mida descubrimiento de líneas, calidad, diversidad y tiempo.
5. Completar los perfiles y fuentes de formato; ampliar los gates de actualización.
6. Cerrar la visualización y la aceptación del HTML final en los entornos
   anunciados, manteniendo el diseño y las funciones previas.

El trabajo de fuentes y perfiles puede avanzar en paralelo con el adaptador.
La aceptación final exige que los bloques funcionen conjuntamente en el mismo
archivo identificado, sin atribuirle pruebas de otros binarios.

**Estado global:** la matriz sigue teniendo 17 criterios, con cinco demostrados
en su alcance medido y doce parciales. Ese reparto no mide esfuerzo pendiente.
No hay un porcentaje global defendible derivado de cartas, scripts, commits o
comprobaciones. Un 100 % de producto debe referirse al alcance fechado y a sus
criterios de aceptación, no a optimalidad ilimitada sobre todas las partidas.

## Fuentes y evidencia consultadas

- [EDOPro principal](https://github.com/edo9300/edopro),
  [espejo archivado](https://github.com/ProjectIgnis/EDOPro),
  [core](https://github.com/edo9300/ygopro-core),
  [wrapper WASM](https://github.com/n1xx1/ocgcore-wasm),
  [CardScripts](https://github.com/ProjectIgnis/CardScripts),
  [BabelCDB](https://github.com/ProjectIgnis/BabelCDB),
  [WindBot](https://github.com/ProjectIgnis/windbot).
- Konami: [reglamento TCG](https://www.yugioh-card.com/en/rulebook/),
  [construcción/listas](https://www.yugioh-card.com/en/limited/),
  [Neuron](https://www.db.yugioh-card.com/yugiohdb/?request_locale=en),
  [OCG](https://www.yugioh-card.com/japan/howto/),
  [lista OCG](https://www.yugioh-card.com/japan/event/limitregulation/),
  [Speed Duel](https://www.yugioh-card.com/en/speedduel/),
  [Rush](https://www.konami.com/yugioh/rushduel/howto/),
  [lista Rush](https://www.konami.com/yugioh/rushduel/howto/limitregulation/),
  [base Rush](https://www.db.yugioh-card.com/rushdb/?request_locale=ja),
  [Master Duel](https://www.konami.com/yugioh/masterduel/us/en/),
  [Duel Links](https://www.konami.com/yugioh/duel_links/en/guide/),
  [formatos alternativos](https://www.yugioh-card.com/en/play/alternate_format_tournaments/)
  y los enlaces específicos de la sección de formatos.
- Proyecto: [matriz de aceptación](OBJETIVO_UNIVERSAL.md),
  [estado y pruebas 37.7](ESTADO_MOTOR_GENERAL.md),
  [recibo del SDK](../src/vendor/ocgcore/source-receipt.json),
  [recibo del HTML](universal-validation/377/html-development-receipt.json),
  [corpus](../tests/fixtures/universal-corpus/README.md),
  [actualización real 1007](universal-validation/native-feed-1007-publication.json).

Las fuentes oficiales consultadas son páginas y documentos concretos, no una
captura completa de todas las bases o de todos los rulings. Los recibos de URLs,
fechas, estado HTTP y hashes se conservan separados de esta explicación.
