# Analizador Yu-Gi-Oh · revisión 28.3

Aplicación en un solo HTML para importar, editar y analizar barajas; incluye actualización de catálogo, restricciones y programa, laboratorio de jugadas y exportación.

**R28.3 verificada:** [descargar Analizador_YuGiOh.html](https://github.com/socramgns/MODERN/raw/ac5f1700848d7ee9d5a6f077d85737bdf54c8b45/Analizador_YuGiOh.html?download=1) · [CI completo](https://github.com/socramgns/MODERN/actions/runs/47571282375), **119/119 grupos**. Build `68a54b8e81ff9e951183159f37bcfb817f4c186896e68f528901fff2bc2f3879`; SHA-256 `31930d873ac0860040149b897840a080a93d23b93446393b7de60a1b05bd3dbe`; **9.328.672 bytes**, **145 archivos JavaScript** y **32 ejemplos**. Los bytes publicados en el feed se descargaron y comprobaron por separado.

R28.3 valida declaraciones sin lista general, booleanos, fechas y contexto de eventos Speed Duel. Corrige también la identidad y persistencia de `noGeneralList`, con recuperación compatible de cachés y copias antiguas cuya integridad se ha verificado. [Uso y alcance](docs/REVISION_FORMATOS_R28.md).

El actualizador respeta «Cancelar» durante las consultas, descargas y validación. Conserva una propuesta anterior si se cancela la nueva antes de guardarse y evita ofrecer un HTML recibido después de cancelar. Los cambios que ya comenzaron a guardarse se completan y se informan como tales. [Cancelación y límites](docs/REVISION_ACTUALIZADOR_R28_3.md).

La tabla TCG incorpora la restricción omitida de **Perfectron Hydradrive Dragon a una copia**: 156 nombres prohibidos, 93 limitados y 7 semilimitados, contrastados con la publicación fechada el 19 de octubre en la revisión del 4 de diciembre de 2026. Las capturas anteriores se conservan y las identidades ambiguas permanecen pendientes. [Contraste y límites](docs/REVISION_DATOS_R28_2.md).

La puntuación competitiva se mantiene **estructural y provisional por elección del usuario**. El importador está preparado para incorporar resultados reales sin presentar una calibración no realizada.

Se mantienen **29/32 criterios operativos (90,625%)**. La estimación global permanece en **aproximadamente 85%, rango orientativo 80–90%**; son medidas distintas. Faltan fuentes y reglas completas por formato, evaluación con tecnologías de asistencia y dispositivos físicos. [Análisis global](docs/ANALISIS_GLOBAL_REVISION28.md) · [Pendientes](docs/ANALISIS_PENDIENTES_REVISION28.md) · [Evidencia](evidence/README.md).
