# Alcance del motor de combos y los datos

Entrega **2026.12-stable.37**: [HTML único sin comprimir](https://github.com/socramgns/MODERN/raw/b3761b831aa09d6e9eece3797e7d768ffb8067a8/Analizador_YuGiOh.html?download=1). Fuente `b3761b831aa09d6e9eece3797e7d768ffb8067a8`; build `03aaf3030afb72fee0674b044dafafb4fa42c75a8921b1ddcaa7da2407d0d6da`; SHA-256 `48c30c04ab56b5eca49085dfec63da93857e4246b505fb91023f3c4d163b3d53`; 9,496,248 bytes.

Se conserva la distribución visual de referencia **Alpha1285**, con los nueve botones principales de formato y las herramientas adicionales en ⚙. La puntuación T0–T3.5 continúa visible como **provisional**, según la decisión del usuario. El alcance es un analizador de barajas con un laboratorio de rutas revisadas; no se acredita una simulación universal del juego.

## Cobertura causal aceptada en R37

El motor trabaja con copias físicas, zonas, propietario y controlador, costes, restricciones, usos e historial. Las rutas admitidas pueden buscarse y reproducirse desde su origen. Un texto de carta, un dato técnico o la participación como material no implementan sus efectos.

El inventario aceptado conserva **seis familias TCG parciales**, **57 IDs explícitos**, **129 asociaciones carta/acción**, **55 adaptadores de prioridad** y **35 ejemplos**. Son los conteos registrados en el recibo R37; no son porcentajes de efectos, cartas completas ni jugadas legales. Cargar un ejemplo prepara un estado inicial. Las acciones disponibles dependen después del estado y de las restricciones vigentes.

El [informe de cobertura](../src/app/coverage.js) contrasta las asociaciones declaradas con los handlers, proveedores, procedimientos y adaptadores realmente cargados. Distingue acciones específicas parciales, invocaciones registradas, acciones básicas de monstruos Normales, cartas sin acciones específicas y Skills fuera del motor causal. También distingue los datos técnicos cotejados de las identidades sin resolver. Las acciones genéricas no amplían por sí solas el inventario de efectos específicos, y Side o Skills no se convierten en cartas activas del escenario. Las políticas de construcción de otros formatos no extienden el motor causal TCG.

Las reproducciones muestran jugadas actuales verificadas por el motor, sus pasos y campos finales, incluidas las cartas físicas y las zonas Campo y Extra. Cambiar mano, objetivo, política, semilla, muestra, formato o contexto invalida las reproducciones anteriores. Un campo inicial declarado no demuestra que se haya ejecutado una invocación apropiada; Monster Reborn exige el historial registrado que corresponda.

## Prioridad y perfiles finitos

En el modo de prioridad explícita, cada jugador cede prioridad mediante una acción. Dos cesiones consecutivas cierran la construcción de la cadena; sus eslabones se resuelven LIFO, uno por acción y sin nuevas activaciones entre ellos. SEGOC conserva los cuatro grupos de turno/rival y obligatorio/opcional. Los opcionales pueden declinarse; una consecuencia obligatoria revisada no se omite para admitir una ruta. Las respuestas se ofrecen por categorías y ventanas registradas. Negar una activación o efecto no devuelve costes físicos ni usos fuera de su regla.

Los procedimientos, materiales, blancos y consecuencias admitidos son finitos. Los perfiles conservados incluyen estos límites:

| Perfil | Comportamiento y límite |
| --- | --- |
| Invocation / Branded / Lubellion | En prioridad, activación y resolución separadas y materiales elegidos al resolver. Lubellion descarta al activar y aplica las restricciones restantes al resolver sin negación. Branded conserva su restricción distinta de todo el turno. Las recetas de Fusión son explícitas. |
| Tenyi / Salamangreat / Ash | Costes físicos, límites por jugador y disparos registrados. Ash responde a categorías de acceso al Deck revisadas. Sunlight Wolf conserva la geometría admitida del Extra izquierdo por controlador. |
| Chengying | Reemplazo de destrucción por efecto sin cadena y sin límite por turno, pagando una carta propia del GY admitida; protege una copia por elección. El disparo opcional de destierro no selecciona objetivos, elige al resolver, exige ambas zonas rivales y usa el límite por nombre/jugador. Damage Step queda excluido del perfil. |
| Synchro / Cyber Twin / Monster Reborn | Recetas de niveles, materiales y destinos revisados. Librarian exige exactamente un Cantante Normal y uno o más no Cantantes Normales que sumen Nivel 5. Cyber Twin usa exactamente dos Cyber Dragon físicos de la mano mediante Invocation, sin sustitutos. Reborn exige historial apropiado realmente ejecutado cuando corresponde. |
| Xyz / Péndulo / Metalfoes | Procedimientos y efectos registrados, con materiales y zonas admitidos; no existe un procedimiento Extra universal. La enumeración Péndulo puede ser incompleta y las solicitudes manuales se validan. Un robo positivo de Metalfoes Fusion queda pendiente tras barajar si se desconoce el orden. Counter en Damage Step sigue fuera del perfil. |
| Spark / Spirit / Blackout / Droll | Conservan sus costes, límites, restricciones y ventanas particulares. Blackout separa el disparo de Token al ser desterrada de su activación normal en prioridad; los reemplazos de destrucción se deciden dentro de la misma resolución. El adaptador opcional de Droll observa adiciones físicas desde el Main Deck durante cadenas registradas y ofrece su respuesta después de cerrarlas, con sus exclusiones de fase. |

La [guía de reglas R24](USO_REGLAS_REVISION24.md) documenta los perfiles heredados de esa revisión; las capacidades del código y los recibos posteriores determinan las ampliaciones aceptadas.

Mirrorjade ofrece activar o declinar su efecto opcional después de terminar la cadena que causó una salida física admitida. Exige que haya sido Invocado por Fusión en el campo de su propietario y llegue al Cementerio o destierro boca arriba. La activación admite las respuestas revisadas, sin devolver costes ni usos. Si resuelve, programa la destrucción de los monstruos rivales actuales en la End Phase de ese turno; esa destrucción no inicia otra cadena. No se inventa un límite por turno para este efecto. Se conserva la programación histórica de la ruta atómica de destierro, sin duplicarla.

## Catálogo, identidades y formatos

El [manifest del catálogo incorporado](../src/data/catalog-manifest.json) conserva **21.986 registros**: **21.888 cotejados con las fuentes técnicas fijadas** y **98 identidades heredadas sin confirmar**. Estas últimas se clasifican en 37 no oficiales, 40 passcodes de prerelease obsoletos y 21 Tokens o registros ajenos a la construcción ordinaria. Las **tres cartas con estadísticas desconocidas están dentro de esas 98**, no son tres identidades adicionales: `100000620`, `101111010` y `101111011`.

La revisión histórica completó 144 campos de 48 registros mediante evidencia secundaria por passcode y tipo completo. Esos valores no certifican identidad oficial, disponibilidad ni efectos implementados. La revisión de las 98 identidades y 32 propuestas conserva las dudas sin migraciones ni selecciones automáticas. Los [expedientes de datos R27](REVISION_DATOS_R27.md) mantienen las observaciones originales; contar incidencias de identidad, estadísticas y propuestas puede contar varias veces una carta.

Los proveedores automáticos de listas revisados son TCG, OCG y GOAT, frente a diez políticas de construcción. Traditional se deriva de TCG; GOAT conserva su semántica de lista blanca. Los pools declarados y los dossiers se pueden importar, revisar, guardar y recuperar, pero no autentican fuentes ni instalan un inventario oficial. Fecha de consulta, fecha efectiva y precisión mensual se conservan separadas. Una fuente inaccesible o inaplicable deja pendiente la comprobación y mantiene la última copia válida.

La evidencia técnica de Rush contrasta 1.200 registros, incluidos 43 Legend, con fuentes fijadas y una referencia de 137 IDs. La regla técnica distingue un monstruo Legend entre Main y Extra, una Mágica y una Trampa en Main. No acredita disponibilidad oficial, fecha efectiva, Skills, desbloqueos ni las reglas digitales completas de Duel Links Rush.

## Actualizaciones de datos y del programa

La base incorporada funciona sin conexión. Las actualizaciones automáticas de datos requieren **el HTML abierto, la opción activada, red y almacenamiento permitidos**. El [coordinador](../src/app/updates.js) y la [política de actualización](../src/data/update-policy.json) usan un TTL de 24 horas para catálogo y seis horas para listas y comprobación de versión del HTML. IndexedDB conserva copias validadas, transacciones, control de revisiones y recuperación de la última copia válida; el navegador y el origen, incluido `file://`, condicionan la persistencia y el acceso por CORS.

El actualizador consulta cinco CDB. Los IDs nuevos se incorporan automáticamente sólo desde `cards.cdb`; no incorpora por sí solo nuevas identidades Rush, Skills o no oficiales de las otras bases. Un catálogo actualizado puede tener más registros que la base incorporada y conserva su propia versión y procedencia. **Actualizar datos o textos no implementa efectos nuevos**.

La [actualización del programa](../src/app/app-updater.js) comprueba el manifiesto, tamaño, SHA-256 y build de otro HTML antes de ofrecer su descarga. El usuario lo guarda y abre. El programa descargado no se ejecuta dentro del HTML actual ni se instala o sobrescribe automáticamente. La comprobación de una descarga y el arranque de la nueva versión son verificaciones separadas.

## Límites y evidencia de aceptación

MAX/MIN, las secuencias de robo y la continuación tras robo conservan el dominio declarado: manos y campos suministrados, acciones registradas, hipótesis explícitas y búsqueda acotada. No demuestran enumeración completa, optimalidad global ni una estrategia óptima con información oculta. Un robo observado exige orden conocido; una hipótesis probabilística no se convierte en un robo real. Los materiales, sustituciones, adjuntos, efectos continuos y consecuencias de salida no revisados requieren perfiles adicionales.

La puntuación estructural sigue provisional y no se presenta como calibración competitiva. El importador de resultados reales satisface C32 dentro de su alcance registrado. Las revisiones operativas C27 y C28 no resuelven las 98 identidades heredadas pendientes ni las tres estadísticas desconocidas.

Hay **29 de 32 criterios verificados**, un recuento sin ponderación. No mide porcentaje global del proyecto, cobertura del juego, esfuerzo ni tiempo restante; no hay una medida global de terminación acreditada. Permanecen pendientes:

- **C29:** inventarios oficiales fechados, mapas CID/passcode/impresión, región y plataforma, Skills, desbloqueos, Legend y contextos históricos.
- **C30:** uso real de tecnología de asistencia.
- **C31:** pruebas en equipos físicos identificados.

Los tres flujos manuales, 27 tareas CSV y 16 indicaciones de C30/C31 siguen **NOT_RUN** en el [registro R37](../evidence/revision37/manual/C30-C31-NOT_RUN.json). Las comprobaciones automatizadas no sustituyen esos usos reales.

El [CI exacto](https://github.com/socramgns/MODERN/actions/runs/50584630865) supera **141/141 grupos**, conservando los 136 comandos de R36 y añadiendo tres, además de sintaxis e integridad. Las nuevas pruebas tienen 29 casos de modelo y 24 comprobaciones de Mirrorjade en el HTML y 14 de la integración de Albaz. La referencia visual conserva 67 comprobaciones. El diagnóstico comprueba 14 casos en cada uno de Chromium, Firefox y WebKit y la apertura local en los tres. También se verifican el build aislado, proveedores reales, los bytes publicados y ocho controles de descarga R36→R37. El informe remoto completo no se descargó; su hash anunciado no se recomputó.

[Estado del proyecto](ESTADO_PROYECTO.md) · [Cambios R37](CAMBIOS_REVISION37.md) · [Índice R37](../evidence/revision37/index.json) · [Evidencia](../evidence/README.md).