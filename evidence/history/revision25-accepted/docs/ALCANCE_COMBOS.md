# Alcance del motor de combos y los datos · revisión 25.2

El motor trabaja con copias físicas, zonas, propietario/controlador, costes, restricciones e historial. Los recorridos admitidos pueden buscarse y reproducirse desde su origen. El texto de una carta y sus metadatos no se ejecutan como reglas ni acreditan por sí solos todos sus efectos.

R25 añade actualización y recuperación de datos, listas revisadas y descarga verificada de otro HTML. Conserva las seis familias, procedimientos y **32 ejemplos** de R24, junto a prioridad, SEGOC, Damage Step, Xyz, Péndulo y análisis de robos inciertos dentro de sus perfiles. No amplía automáticamente el dominio del motor por descargar cartas nuevas. La [guía R24](USO_REGLAS_REVISION24.md) sigue describiendo estos perfiles conservados; cargar un ejemplo prepara un estado inicial y no juega automáticamente.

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

La base incorporada conserva **21.986 registros técnicos**; ese número no representa efectos implementados. El catálogo activo puede crecer por passcodes técnicos exactos sin convertirlos en nuevos perfiles de efectos. El HTML, los datos activos y las listas tienen identidades y fechas separadas. Se conserva la baraja física y se invalidan análisis anteriores al cambiar el contexto. Un perfil cuyo texto técnico cambió queda pendiente de revisión.

Los proveedores de listas revisados son TCG, OCG y GOAT. Sus snapshots secundarios no autentican todos los pools, Skills, Legend, eventos ni disponibilidad oficial. Se conserva la precisión mensual de la fuente y una consulta reciente no inventa la fecha efectiva ni certifica vigencia oficial. GOAT mantiene la semántica de lista blanca. Un proveedor desconocido, corrupto, futuro o inaccesible conserva la última copia válida y un estado pendiente.

La base y el motor funcionan con los datos incorporados sin conexión. La comprobación automática solo puede ejecutarse mientras el HTML está abierto, con la opción activada y conexión disponible; no hay un proceso que siga actualizando el archivo cuando está cerrado. Los datos descargados se guardan en el almacenamiento del navegador y se restauran antes de hidratar las sesiones. La persistencia, el acceso a red y CORS dependen del navegador y del origen, incluido `file://`. Si no hay almacenamiento durable o una fuente falla, la aplicación conserva la base o la última copia válida y muestra el estado pendiente. Las comprobaciones GUI mediante un origen HTTPS controlado no demuestran actualización desde todos los orígenes `file://`; la apertura local del HTML corresponde a su comando CI específico.

«Descargar nuevo HTML verificado» comprueba el manifiesto conocido, el tamaño, SHA-256, revisión y build del archivo, y ofrece un archivo para guardar. El usuario debe guardar y abrir ese nuevo HTML. No se sobrescribe silenciosamente el archivo actual, no se instala automáticamente y no se ejecuta el HTML descargado durante su comprobación.

## Límites abiertos

Las recetas, materiales, blancos y consecuencias de salida son finitos. Los efectos de sustitución desconocidos, materiales con restricciones o adjuntos no revisados y protecciones compuestas de varias copias de Chengying necesitan perfiles adicionales. Counter en Damage Step permanece excluido. Metalfoes Fusion puede barajarse, pero un robo positivo posterior queda pendiente si se desconoce el orden.

MAX/MIN y los robos cronológicos conservan su dominio declarado: manos y campos completos suministrados, acciones registradas y búsqueda acotada. No prueban una estrategia óptima general con información oculta. El objetivo es un analizador de barajas con un laboratorio de rutas revisadas; no se declara simulación universal de cualquier duelo.

La puntuación permanece estructural y provisional por decisión del usuario; el importador de resultados reales satisface C32 sin exigir calibración competitiva externa. C27–C31 siguen pendientes: 98 identidades heredadas, estadísticas de 51 monstruos y 32 propuestas; fuentes de disponibilidad y reglas de formato; evaluación con tecnologías de asistencia y dispositivos físicos. Los 27/32 criterios cerrados equivalen al 84,375 % de ese listado operativo, no a un porcentaje global del producto, esfuerzo o tiempo restante.

La auditoría actual de ingeniería sitúa el avance global alrededor del **80 %**, con intervalo orientativo **75–85 %**, para el analizador autoactualizable de alcance declarado. Es una estimación subjetiva con pesos y grados de madurez explícitos; no mide cobertura de todo el juego ni porcentaje de tiempo o esfuerzo restante. Es independiente de los 27/32 criterios operativos y no se recalcula automáticamente cuando una ejecución CI pasa.

## Validación y documentos

El candidato aceptado de R25.2 es `d7a7defabaf401ddbbcd09b07ecb1f59d1bcab49`, con [CI remoto](https://github.com/socramgns/MODERN/actions/runs/46089451794) **104/104 grupos**: 102 comandos más sintaxis y conservación del artefacto. El resumen compacto observado `R25_CI_RESULT` vincula commit, ejecución, build y SHA-256. El trabajo de publicación y la descarga HTTPS real del feed tienen evidencias separadas. No se descargó el informe remoto completo ni se recalculó su hash anunciado sobre bytes recuperados.

La GUI focal pasó **27/27** sobre el HTML exacto, sin inyección de fuente, con transporte controlado, SQLite incorporado e IndexedDB real. La batería focal de fuente pasó **59/59 grupos** con igualdad del fingerprint antes y después; incluye modelos y un publicador sintético local. Son ejecuciones independientes y no se suman como una batería local completa de 104 grupos. El transporte controlado no es una observación nueva de los servidores de las fuentes.

Build `540027188937b0dce219a14f9584cab9484b7095e30e089530f76c59c12e502e`; SHA-256 del HTML `381b584ce6e5132890564d18fe652e8f5a656d7c297ab088acbb39c7ede1f300`; **8.609.847 bytes**, **141 archivos JavaScript** y **32 ejemplos**.

[Estado R25](ESTADO_PROYECTO.md) · [Pendientes R25](ANALISIS_PENDIENTES_REVISION25.md) · [Evidencia](../evidence/README.md) · [Alcance R24 archivado](../evidence/history/revision24-accepted/docs/ALCANCE_COMBOS.md)
