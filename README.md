# Analizador Yu-Gi-Oh · revisión 26

La aplicación se entrega en **un único HTML sin comprimir**: catálogo, editor, importación y exportación, análisis estructural, probabilidades y laboratorio de jugadas. Para usarla basta abrir el archivo en un navegador.

R26 incorpora pools declarados con comprobación SHA-256, vista previa, guardado por formato, selección explícita, recuperación y reversión. Conserva las cartas de la baraja y comprueba de nuevo los pools incluidos en sesiones recuperadas. [Guía de pools](docs/USO_POOLS_REVISION26.md).

El expediente añade **40 correspondencias técnicas exactas entre los 98 IDs heredados**, contrastadas con dos mapas originales fijados por commit y hash. Son evidencia de renombres de scripts; las cartas y sus estadísticas se conservan. [Evidencia y límites](docs/REVISION_IDENTIDADES_R26.md).

También mejora el foco de teclado, los mensajes, los motivos de controles deshabilitados y el contraste del panel de actualizaciones. Las pruebas automatizadas no acreditan lectores de pantalla ni dispositivos físicos.

Se mantienen las actualizaciones automáticas de catálogo y listas técnicas TCG/OCG/GOAT y la descarga verificada de nuevas versiones del HTML. La puntuación competitiva sigue **estructural y provisional por decisión del usuario**; el importador de resultados reales continúa disponible.

**Estado de entrega:** candidato R26 en validación. La última aceptación completa sigue siendo [R25.2, HTML sin comprimir](https://github.com/socramgns/MODERN/raw/f48fbd57820bf1fac676180ef2ae41291de9175e/Analizador_YuGiOh.html?download=1). Los resultados de R25.2 se conservan en su [archivo de documentación](evidence/history/revision25-accepted/archive-manifest.json) y no se atribuyen a los bytes nuevos.

[Estado del proyecto](docs/ESTADO_PROYECTO.md) · [Pendientes R26](docs/ANALISIS_PENDIENTES_REVISION26.md) · [Evidencia](evidence/README.md) · [Guía del laboratorio](docs/USO_REGLAS_REVISION24.md).
