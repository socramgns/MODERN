# Analizador Yu-Gi-Oh · revisión 26

**R27 en validación:** integra la revisión histórica de estadísticas, las decisiones técnicas de identidad y evidencia Rush Legend en el mismo HTML. [Cambios y límites R27](docs/REVISION_DATOS_R27.md). La aceptación y los enlaces de R26 indicados abajo conservan su alcance original hasta completar la nueva validación.

La aplicación se entrega en **un único HTML sin comprimir**: catálogo, editor, importación y exportación, análisis estructural, probabilidades y laboratorio de jugadas. Para usarla basta abrir el archivo en un navegador.

R26 incorpora pools declarados con comprobación SHA-256, vista previa, guardado por formato, selección explícita, recuperación y reversión. Conserva las cartas de la baraja y comprueba de nuevo los pools incluidos en sesiones recuperadas. [Guía de pools](docs/USO_POOLS_REVISION26.md).

El expediente añade **40 correspondencias técnicas exactas entre los 98 IDs heredados**, contrastadas con dos mapas originales fijados por commit y hash. Son evidencia de renombres de scripts; las cartas y sus estadísticas se conservan. [Evidencia y límites](docs/REVISION_IDENTIDADES_R26.md).

También mejora el foco de teclado, los mensajes, los motivos de controles deshabilitados y el contraste del panel de actualizaciones. Las pruebas automatizadas no acreditan lectores de pantalla ni dispositivos físicos.

Se mantienen las actualizaciones automáticas de catálogo y listas técnicas TCG/OCG/GOAT y la descarga verificada de nuevas versiones del HTML. La puntuación competitiva sigue **estructural y provisional por decisión del usuario**; el importador de resultados reales continúa disponible.

**R26 verificada:** [descargar HTML sin comprimir](https://github.com/socramgns/MODERN/raw/d61648bb184eb0b58fa79c14252ff7c4a052fb61/Analizador_YuGiOh.html?download=1). [CI completo](https://github.com/socramgns/MODERN/actions/runs/46215484122): **108/108 grupos**. La publicación del feed y sus bytes se comprobaron por separado. Build `900b61991aa2ba6985a8f3aad571313f218ec4645f693b0e40f0c5784789873d`; SHA-256 `883f835fe40c4ff6b5b3181aedf8447b8bf2580ae5f652e1e227d712554f89c2`; **8814707 bytes**.

[Estado del proyecto](docs/ESTADO_PROYECTO.md) · [Pendientes R26](docs/ANALISIS_PENDIENTES_REVISION26.md) · [Evidencia](evidence/README.md) · [Guía del laboratorio](docs/USO_REGLAS_REVISION24.md).
