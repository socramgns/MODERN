# Alcance del motor de combos y los datos · revisión 27

El motor trabaja con copias físicas, zonas, propietario/controlador, costes, restricciones e historial. Los recorridos admitidos pueden buscarse y reproducirse desde su origen. El texto de una carta y sus metadatos no se ejecutan como reglas ni acreditan por sí solos todos sus efectos.

R27 amplía la evidencia de datos y la recuperación, conservando las seis familias registradas, **56 cartas con 123 asociaciones de acciones específicas**, los perfiles genéricos admitidos y **32 ejemplos**. No añade un procedimiento Extra universal ni efectos para todo el catálogo. Cargar un ejemplo prepara un estado inicial. [Guía de los perfiles conservados](USO_REGLAS_REVISION24.md).

## Perfiles conservados de R24

| Perfil añadido en R24 | Comportamiento y límite |
| --- | --- |
| Invocation / Branded / Lubellion | Activación y resolución separadas; materiales elegidos al resolver. Lubellion descarta al activar y aplica las restricciones restantes al resolver sin negación. Branded conserva su restricción distinta de todo el turno. |
| Tenyi / Salamangreat / Ash | Costes físicos, respuestas por categorías de acceso al Deck expresamente registradas, límites por jugador y disparos SEGOC. No se asigna una respuesta por el nombre de una carta. |
| Chengying | Reemplazo de destrucción por efecto sin cadena ni límite por turno, con una carta propia GY admitida; protege una copia por elección. Disparo opcional de destierro sin objetivo, una vez por nombre/jugador; elige al resolver y exige ambas zonas rivales disponibles. Excluye Damage Step. |
| Librarian / Cyber Twin | Synchro de Nivel 5 con exactamente un Cantante Normal y uno o más no Cantantes Normales revisados. Cyber Twin usa exactamente dos Cyber Dragon de la mano mediante Invocation, sin sustitutos. Reborn exige historial apropiado realmente ejecutado. |
| Metalfoes | Fusion con materiales físicos admitidos para Adamante; Counter y Combination distinguen activación y disparos. Barajar antes de robar mantiene la resolución pendiente si el orden se desconoce; Counter en Damage Step sigue fuera del perfil. |
| Datos y formatos | Solicitud exacta vinculada a passcodes y copia revisable de datos; correcciones de construcción de los diez formatos. No autentica pools, disponibilidad ni nuevas estadísticas oficiales. |

## Prioridad, decisiones y conservación

- Cada jugador cede prioridad explícitamente. Dos cesiones consecutivas cierran la construcción; la cadena se resuelve LIFO, un eslabón por acción y sin nuevas activaciones entre eslabones.
- SEGOC conserva los cuatro grupos de turno/rival y obligatorio/opcional. Los opcionales pueden declinarse; las consecuencias obligatorias revisadas no se omiten para admitir una ruta.
- Las respuestas se ofrecen por tipo y categoría revisados. Negar una activación o efecto no devuelve costes físicos ni concede usos fuera de su regla.
- Los procedimientos de Fusión/Synchro registrados usan sus zonas admitidas; Sunlight Wolf conserva la geometría revisada del Extra izquierdo. No se incorpora un procedimiento Extra universal.
- Un campo inicial es una declaración, no una invocación presenciada. Reborn exige el procedimiento propio realmente ejecutado cuando corresponde. Las hipótesis probabilísticas permanecen separadas de los robos observados.

## Versiones de datos y reglas

El catálogo conserva **21.986 registros**, con 21.888 cotejados con las fuentes técnicas fijadas y **98 identidades heredadas sin confirmar**: 37 no oficiales, 40 passcodes de prerelease obsoletos y 21 Tokens o registros ajenos a la construcción ordinaria. R27 documenta las 98 identidades y 32 propuestas sin migraciones, selecciones automáticas ni decisiones humanas. Las **48 cartas con 144 campos completados** usan evidencia histórica secundaria por ID y tipo completos; **tres registros conservan estadísticas desconocidas**. La disponibilidad y la identidad oficial no se certifican ni se promueven por disponer de esos valores.

Los 43 Legend de 1.200 registros Rush se contrastan con fuentes técnicas fijadas y una lista de referencia de 137 IDs. El límite técnico considera un monstruo entre Main y Extra, una Mágica y una Trampa en Main. No se inventa una fecha efectiva ni se acredita la disponibilidad oficial, los desbloqueos o las reglas digitales de Duel Links Rush.

Los proveedores automáticos de listas revisados son TCG, OCG y GOAT, frente a diez políticas de construcción. Los pools declarados pueden importarse y comprobarse; su integridad no los convierte en inventarios oficiales. GOAT conserva la semántica de lista blanca. Fecha de consulta, fecha efectiva y precisión mensual permanecen separadas, y una fuente inaccesible o inaplicable conserva la última copia válida y un estado pendiente.

La base funciona sin conexión. La comprobación automática necesita el HTML abierto, la opción activada y acceso permitido a red y almacenamiento. El TTL es de 24 horas para catálogo y seis horas para listas y versión del HTML; los datos se conservan en IndexedDB con validación, transacciones, control de revisiones y reversión. Se consultan cinco CDB y los nuevos IDs se añaden automáticamente sólo desde `cards.cdb`; nuevas identidades Rush, Skills y no oficiales no se importan solas. Descargar datos no implementa efectos nuevos. La descarga del programa ofrece un HTML comprobado para guardar y abrir; no sobrescribe ni ejecuta automáticamente el archivo nuevo. Las condiciones de persistencia, CORS y acceso de red dependen del navegador y del origen, incluido `file://`.

## Límites abiertos

Las recetas, materiales, blancos y consecuencias de salida son finitos. Los efectos de sustitución desconocidos, materiales con restricciones o adjuntos no revisados y protecciones compuestas de varias copias de Chengying necesitan perfiles adicionales. Counter en Damage Step permanece excluido. Metalfoes Fusion puede barajarse, pero un robo positivo posterior queda pendiente si se desconoce el orden.

MAX/MIN y los robos cronológicos conservan su dominio declarado: manos y campos completos suministrados, acciones registradas y búsqueda acotada. No prueban una estrategia óptima general con información oculta. El objetivo es un analizador de barajas con un laboratorio de rutas revisadas; no se declara simulación universal de cualquier duelo.

La puntuación permanece estructural y provisional por decisión del usuario. El importador de resultados reales satisface C32 sin exigir calibración competitiva externa. C27 y C28 satisfacen las revisiones documentadas de 98 identidades, 32 propuestas y 51 casos estadísticos originales; quedan 98 identidades sin confirmar y tres estadísticas desconocidas. No se certifica el origen oficial ni la identidad de esas cartas.

La revisión documentada satisface C27 y C28 en su alcance operativo: **29 de 32 criterios (90,625 %)**, con **C29, C30 y C31 pendientes**. Ese cociente cuenta criterios y no mide esfuerzo, tiempo restante ni cobertura de todo el juego. La estimación global de ingeniería permanece en **aproximadamente 85 %**, con intervalo orientativo **80–90 %**. Es un juicio de madurez del analizador de alcance declarado y no se recalcula a partir del número de pruebas aprobadas.

## Validación y documentos

El commit aceptado de R27 es `d85d235fd2dd1aa40ba7eb80607492d32311efeb`. [CI remoto](https://github.com/socramgns/MODERN/actions/runs/47178813318): **115/115 grupos** (113 comandos, más sintaxis y conservación del HTML). Se conservaron los 106 comandos de R26, sus argumentos y orden, y se añadieron siete. El resumen compacto observado vincula commit, ejecución, build y SHA-256. Las puertas de arranque de Chromium, Firefox y WebKit, compatibilidad estricta y publicación terminaron correctamente. No se descargó el informe remoto completo ni se recomputó su hash anunciado. Los bytes del feed se verificaron mediante una descarga HTTPS separada.

La GUI final pasó **36/36** y el contexto **20/20** sobre estos bytes. Las comprobaciones de dos pestañas usan IndexedDB nativo. Las verificaciones HTTP automatizadas y la apertura local de CI no acreditan actualización desde cualquier origen `file://`, tecnologías de asistencia ni equipos físicos.

Build `32bf641f5ecfc91f1fcbec6d1be6e31f1cf849f6bc2c90f1978d3d6acafd4c12`; SHA-256 `5824aebacec17c8f4cc3fa3d64cf165d5f37564af3435e83047227a5cb0893e5`; **9.311.159 bytes**, **145 archivos JavaScript** y **32 ejemplos**.

[Estado R27](ESTADO_PROYECTO.md) · [Pendientes R27](ANALISIS_PENDIENTES_REVISION27.md) · [Revisión de datos](REVISION_DATOS_R27.md) · [Evidencia](../evidence/README.md) · [R26 archivada](../evidence/history/revision26-accepted/archive-manifest.json).
