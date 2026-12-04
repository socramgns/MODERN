# Analizador Yu-Gi-Oh · revisión 28

La aplicación se entrega en **un único HTML sin comprimir**: catálogo, editor, importación y exportación, análisis estructural, probabilidades y laboratorio de jugadas. El usuario final sólo necesita abrir el archivo en un navegador.

**R28 en verificación:** el mismo [HTML de desarrollo](Analizador_YuGiOh.html) corrige las declaraciones sin lista general, la coherencia de fechas y el contexto de eventos Speed Duel. Añade una plantilla descargable, diagnóstico y recuperación de sesiones anteriores como pendientes. [Uso y alcance R28](docs/REVISION_FORMATOS_R28.md). La aceptación de 115 grupos que sigue pertenece a R27; el runner R28 exige 118 grupos.

**Última entrega aceptada: R27.**

**R27 verificada:** [descargar Analizador_YuGiOh.html](https://github.com/socramgns/MODERN/raw/d85d235fd2dd1aa40ba7eb80607492d32311efeb/Analizador_YuGiOh.html?download=1) · [CI completo](https://github.com/socramgns/MODERN/actions/runs/47178813318), **115/115 grupos**. La descarga del feed se contrastó por separado con los bytes aceptados. Build `32bf641f5ecfc91f1fcbec6d1be6e31f1cf849f6bc2c90f1978d3d6acafd4c12`; SHA-256 `5824aebacec17c8f4cc3fa3d64cf165d5f37564af3435e83047227a5cb0893e5`; **9.311.159 bytes**, **145 archivos JavaScript** y **32 ejemplos**.

R27 documenta las 98 identidades heredadas y 32 propuestas sin sustituir passcodes; completa 144 campos estadísticos de 48 cartas con fuentes históricas revisadas y mantiene tres registros desconocidos por conflicto de evidencia. Añade evidencia técnica para 43 cartas Rush Legend y protege la recuperación de copias cuando otra pestaña cambia el catálogo. [Revisión y límites R27](docs/REVISION_DATOS_R27.md).

Se conservan los pools declarados, la búsqueda y reproducción de rutas, las seis familias registradas y 32 ejemplos. Los 21.986 registros técnicos no equivalen a efectos implementados para todas las cartas. La puntuación competitiva permanece **estructural y provisional por decisión del usuario** y el importador de resultados reales sigue disponible.

La actualización de catálogo y listas TCG/OCG/GOAT funciona con el HTML abierto, la opción activada y acceso permitido a red y almacenamiento. El nuevo programa se descarga como HTML verificado para guardar y abrir. [Actualización y recuperación](docs/ACTUALIZACIONES_REVISION25.md) · [Uso de pools](docs/USO_POOLS_REVISION26.md).

Se han cerrado **29/32 criterios operativos (90,625 %)**. La estimación global es **aproximadamente 85 % (80–90 %)**; son medidas distintas. Siguen pendientes las fuentes y reglas completas por formato, la evaluación con tecnologías de asistencia y las pruebas físicas. [Estado del proyecto](docs/ESTADO_PROYECTO.md) · [Pendientes R27](docs/ANALISIS_PENDIENTES_REVISION27.md) · [Evidencia](evidence/README.md).

R26 conserva [su documentación y aceptación originales](evidence/history/revision26-accepted/archive-manifest.json). Sus 108 grupos y resultados pertenecen a su propio HTML.

[Análisis global detallado](docs/ANALISIS_GLOBAL_REVISION27.md).
