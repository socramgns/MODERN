# Analizador Yu-Gi-Oh · revisión 25.2

[**Descargar el HTML aceptado R25.2**](https://github.com/socramgns/MODERN/raw/d7a7defabaf401ddbbcd09b07ecb1f59d1bcab49/Analizador_YuGiOh.html?download=1) · [Estado y alcance](docs/ESTADO_PROYECTO.md)

La aplicación se entrega en **un único HTML sin comprimir**. Descárgalo y ábrelo en un navegador: incorpora catálogo, editor de Main/Extra/Side, importación y exportación, análisis estructural, probabilidades y laboratorio de rutas físicas. Su uso no requiere instalar Python, Node ni Codex.

R25 incorpora actualización del catálogo técnico de cinco archivos BabelCDB mediante SQLite incluido en el HTML; comprobación de listas LFLists para TCG, OCG y GOAT; almacenamiento transaccional con última copia válida; restauración al abrir, reversión y copias JSON; y descarga verificada de una nueva versión del HTML. Los nuevos datos se publican después de guardarse. Las cantidades e identidades físicas de la baraja se conservan y los análisis anteriores se invalidan cuando cambia su contexto.

En **Actualizaciones y recuperación**, «Buscar y aplicar datos» comprueba las fuentes disponibles. Puedes conservar la comprobación automática, exportar/restaurar una copia de actualizaciones y volver a los datos anteriores. «Descargar nuevo HTML verificado» entrega otro archivo para que lo guardes y abras; no sobrescribe silenciosamente el que estás usando. Sin conexión se conserva la última copia válida; un fallo de fuente mantiene los datos anteriores y se muestra como pendiente.

Los proveedores son fuentes técnicas secundarias. Las fechas mensuales de LFLists conservan su precisión y no inventan un día efectivo; la fecha de consulta no certifica vigencia oficial. GOAT conserva su lista blanca. Las fuentes sin proveedor revisado, los pools digitales, Skills, Legend y reglas de evento mantienen sus pendientes. Actualizar metadatos o restricciones no implementa efectos nuevos: los perfiles cuyo texto técnico cambió requieren revisión. El motor conserva búsquedas acotadas y perfiles registrados, sin optimalidad universal.

La puntuación principal es **estructural y provisional por decisión del usuario**. El importador permite aportar resultados reales; los ejemplos incluidos no son resultados de torneo ni una tasa de victoria.

Aceptación del candidato `d7a7defabaf401ddbbcd09b07ecb1f59d1bcab49`: [CI remoto](https://github.com/socramgns/MODERN/actions/runs/46089451794) **104/104 grupos**. GUI focal **27/27** y fuente **59/59 grupos**, con ámbitos independientes. La publicación del feed y su descarga HTTPS real se verificaron por separado. [Evidencia y límites de cada registro](evidence/README.md).

Build `540027188937b0dce219a14f9584cab9484b7095e30e089530f76c59c12e502e`; SHA-256 del HTML `381b584ce6e5132890564d18fe652e8f5a656d7c297ab088acbb39c7ede1f300`; **8.609.847 bytes**, **141 archivos JavaScript** y **32 ejemplos**.

La auditoría actual de ingeniería sitúa el avance global alrededor del **80 %**, con intervalo orientativo **75–85 %**, para el analizador autoactualizable de alcance declarado. Es una estimación subjetiva con pesos y grados de madurez explícitos; no mide cobertura de todo el juego ni porcentaje de tiempo o esfuerzo restante. Es independiente de los 27/32 criterios operativos y no se recalcula automáticamente cuando una ejecución CI pasa.

Se conservan las 32 definiciones originales: **27/32 verificadas y C27–C31 pendientes**. El **84,375 %** cuenta únicamente esas filas operativas sin ponderar; no mide la terminación global del producto, todas las cartas o reglas, esfuerzo, tiempo restante ni una tasa de victoria.

Siguen pendientes las **98 identidades heredadas**, las estadísticas de **51 monstruos** y **32 propuestas**, además de fuentes fechadas para disponibilidad, pools, Skills, desbloqueos, Legend y reglas particulares de formato. C30 y C31 requieren evaluación real con tecnologías de asistencia y experiencias registradas en equipos físicos. Las plantillas, la emulación y los estados `NOT_RUN` no cierran esos criterios. La puntuación sigue estructural y **provisional por decisión del usuario**; su etiquetado e importador satisfacen C32 y no requieren una calibración competitiva externa para este cierre.

[Guía de actualizaciones y recuperación](docs/ACTUALIZACIONES_REVISION25.md) · [Método de la estimación global](evidence/revision25/local/global-product-assessment.json)

[Pendientes R25](docs/ANALISIS_PENDIENTES_REVISION25.md) · [Guía del laboratorio y perfiles R24 conservados](docs/USO_REGLAS_REVISION24.md) · [Alcance de los perfiles heredados](docs/ALCANCE_COMBOS.md) · [Documentación R24 archivada](evidence/history/revision24-accepted/README.md)
