# Estado del proyecto · revisión 25.2

[Descargar el candidato aceptado R25.2](https://github.com/socramgns/MODERN/raw/d7a7defabaf401ddbbcd09b07ecb1f59d1bcab49/Analizador_YuGiOh.html?download=1). La entrega sigue siendo un HTML único con catálogo, interfaz y motor incorporados.

La aceptación corresponde al commit `d7a7defabaf401ddbbcd09b07ecb1f59d1bcab49` y al [workflow remoto](https://github.com/socramgns/MODERN/actions/runs/46089451794). Build `540027188937b0dce219a14f9584cab9484b7095e30e089530f76c59c12e502e`; SHA-256 del HTML `381b584ce6e5132890564d18fe652e8f5a656d7c297ab088acbb39c7ede1f300`; **8.609.847 bytes**, **141 archivos JavaScript** y **32 ejemplos**.

La aceptación completa procede del CI remoto: **104/104 grupos**, con 102 comandos más sintaxis y conservación del artefacto. Se observaron el resumen público compacto `R25_CI_RESULT`, vinculado al commit, ejecución, build y SHA-256, y los pasos obligatorios satisfactorios del trabajo de verificación. No se descargaron el informe remoto completo ni sus filas individuales; su hash anunciado no se presenta como recomputado sobre bytes descargados.

La puerta estricta exige al menos dos motores ejecutados y éxito en todos los ejecutados. Un paso obligatorio separado comprueba tres arranques reales —Chromium, Firefox y WebKit— y sus versiones. Estos resultados proceden del workflow versionado y sus estados remotos observados; no implican haber recuperado cada JSON individual de navegador.

La comprobación focal GUI pasó **27/27** sobre el HTML exacto, sin inyección de fuente, con transporte controlado y almacenamiento real del navegador. La batería focal de fuente pasó **59/59 grupos** con igualdad del fingerprint antes y después. Son ejecuciones independientes: no se suman como una batería local completa de 104 grupos. La GUI no acredita por sí sola navegación `file://`, tecnologías de asistencia ni dispositivos físicos.

El trabajo separado de publicación terminó correctamente. Una descarga HTTPS posterior comprobó por separado el manifiesto y el HTML del feed `actualizaciones/analizador-yugioh`, commit de feed `1ddff9ba5b74ac15a9ef8449d0ff3a0066172977`, con HTTP 200 y los mismos bytes, build, SHA-256 y commit de fuente aceptados. El éxito del trabajo y el recibo de descarga son evidencias distintas.

[Actualizaciones, correcciones y límites de la verificación](ACTUALIZACIONES_REVISION25.md) · [Método de la estimación global](../evidence/revision25/local/global-product-assessment.json)

## Cambios de R25.2

R25 incorpora actualización del catálogo técnico de cinco archivos BabelCDB mediante SQLite incluido en el HTML; comprobación de listas LFLists para TCG, OCG y GOAT; almacenamiento transaccional con última copia válida; restauración al abrir, reversión y copias JSON; y descarga verificada de una nueva versión del HTML. Los nuevos datos se publican después de guardarse. Las cantidades e identidades físicas de la baraja se conservan y los análisis anteriores se invalidan cuando cambia su contexto.

Los proveedores son fuentes técnicas secundarias. Las fechas mensuales de LFLists conservan su precisión y no inventan un día efectivo; la fecha de consulta no certifica vigencia oficial. GOAT conserva su lista blanca. Las fuentes sin proveedor revisado, los pools digitales, Skills, Legend y reglas de evento mantienen sus pendientes. Actualizar metadatos o restricciones no implementa efectos nuevos: los perfiles cuyo texto técnico cambió requieren revisión. El motor conserva búsquedas acotadas y perfiles registrados, sin optimalidad universal.

La revisión conserva los 32 ejemplos y los perfiles físicos de R24. No declara efectos adicionales por el número de registros del catálogo. Un campo inicial sigue siendo una declaración; no acredita invocaciones anteriores. Las probabilidades de acceso no garantizan completar una jugada y las rutas exploradas no prueban una estrategia óptima general.

## Avance global y criterios operativos

La auditoría actual de ingeniería sitúa el avance global alrededor del **80 %**, con intervalo orientativo **75–85 %**, para el analizador autoactualizable de alcance declarado. Es una estimación subjetiva con pesos y grados de madurez explícitos; no mide cobertura de todo el juego ni porcentaje de tiempo o esfuerzo restante. Es independiente de los 27/32 criterios operativos y no se recalcula automáticamente cuando una ejecución CI pasa.

Se conservan las 32 definiciones originales: **27/32 verificadas y C27–C31 pendientes**. El **84,375 %** cuenta únicamente esas filas operativas sin ponderar; no mide la terminación global del producto, todas las cartas o reglas, esfuerzo, tiempo restante ni una tasa de victoria.

RESUMEN_CRITERIOS_R25: 27 de 32 criterios verificados en el alcance operativo; C27–C31 siguen pendientes. R25 añade actualización y recuperación sin cambiar las definiciones originales ni presentar nuevas evidencias externas como cerradas.

| ID | Entregable | Criterio de aceptación conservado | Estado |
| --- | --- | --- | --- |
| C01 | Entrega HTML única | Abrir el archivo sin instalación; catálogo y cálculo incorporados. | VERIFICADO EN SU ALCANCE OPERATIVO |
| C02 | Compilación y descarga | Build reproducible, hash del HTML y bytes publicados/descargados iguales. | VERIFICADO EN SU ALCANCE OPERATIVO |
| C03 | Catálogo técnico | Fuente CDB fijada, integridad y procedencia contrastadas; incertidumbre explícita. | VERIFICADO EN SU ALCANCE OPERATIVO |
| C04 | Editor y construcción | Main, Extra, Side y Skills conservan cantidades y validación de construcción por formato. | VERIFICADO EN SU ALCANCE OPERATIVO |
| C05 | Importación | JSON/YDK y escenarios físicos se importan con validación y rechazo de entradas inválidas. | VERIFICADO EN SU ALCANCE OPERATIVO |
| C06 | Exportación | JSON/YDK e informes conservan lo que admite cada formato; las limitaciones de YDK se indican. | VERIFICADO EN SU ALCANCE OPERATIVO |
| C07 | Estadísticas | Cálculos base verificados y estadísticas desconocidas diferenciadas de cero y variable. | VERIFICADO EN SU ALCANCE OPERATIVO |
| C08 | Probabilidad inicial | Probabilidades y muestreo de mano inicial con supuestos, semilla y límites explícitos. | VERIFICADO EN SU ALCANCE OPERATIVO |
| C09 | Estado físico y costes | UID, propietario/controlador, inventario, costes y presupuestos se conservan en paquetes registrados. | VERIFICADO EN SU ALCANCE OPERATIVO |
| C10 | Búsqueda y replay | Búsqueda acotada y reproducción desde el origen rechazan costes/estados/historias falsificados. | VERIFICADO EN SU ALCANCE OPERATIVO |
| C11 | Seis rutas de familias | Los seis ejemplos de familias registradas alcanzan sus objetivos y se reproducen; no todas sus cartas. | VERIFICADO EN SU ALCANCE OPERATIVO |
| C12 | Spark y Azure | Synchro real, protección, historial, Reborn y ventanas registradas con sus restricciones. | VERIFICADO EN SU ALCANCE OPERATIVO |
| C13 | Spirit | Negación GY y resurrección de Spirit Link conservan costes, origen, uso y restricción continua. | VERIFICADO EN SU ALCANCE OPERATIVO |
| C14 | Sunlight Wolf | Geometría declarada, recuperación no dirigida, historial, usos por jugador y bloqueos de nombre. | VERIFICADO EN SU ALCANCE OPERATIVO |
| C15 | Tres motores y archivo local | CI completo y comprobación entre Chromium/Firefox/WebKit; entrega por archivo local verificada. | VERIFICADO EN SU ALCANCE OPERATIVO |
| C16 | Albaz al invocarse Normal | Descarte real y Fusión a perfiles Lubellion/Mirrorjade usando el propio Albaz y un material rival admitido. | VERIFICADO EN SU ALCANCE OPERATIVO |
| C17 | Albaz tras Reborn | Llegada real desde GY, propietario conservado, disparo pertinente, coste/negación/HOPT y replay. | VERIFICADO EN SU ALCANCE OPERATIVO |
| C18 | Prioridad y cadenas generales | Componer activaciones y respuestas generales de los perfiles revisados con controles de prioridad. | VERIFICADO EN SU ALCANCE OPERATIVO |
| C19 | Efectos simultáneos generales | Registrar SEGOC y cadenas conjuntas de ambos jugadores, además de declinaciones explícitas. | VERIFICADO EN SU ALCANCE OPERATIVO |
| C20 | Damage Step completo | Ventanas, respuestas y efectos pertinentes de los perfiles revisados se modelan explícitamente. | VERIFICADO EN SU ALCANCE OPERATIVO |
| C21 | Flip | Invocación por Volteo y efectos Flip con sus oportunidades, costes y respuestas. | VERIFICADO EN SU ALCANCE OPERATIVO |
| C22 | Ataques múltiples | Presupuestos de ataques adicionales, objetivos y cambios de estado para perfiles registrados. | VERIFICADO EN SU ALCANCE OPERATIVO |
| C23 | Xyz | Procedimiento, rangos, materiales superpuestos, costes y consecuencias de perfiles revisados. | VERIFICADO EN SU ALCANCE OPERATIVO |
| C24 | Péndulo | Escalas, espacios y llegadas simultáneas desde mano/Extra para perfiles revisados. | VERIFICADO EN SU ALCANCE OPERATIVO |
| C25 | Varios robos inciertos | Probabilidades conjuntas con varios eventos de azar, testigos, pesos y masa desconocida. | VERIFICADO EN SU ALCANCE OPERATIVO |
| C26 | Decisiones rivales | Ampliar decisiones dentro de rutas probabilísticas, más allá de los paquetes y políticas actuales. | VERIFICADO EN SU ALCANCE OPERATIVO |
| C27 | Identidades y propuestas | Revisión documentada de las 98 identidades heredadas y 32 propuestas sin sustituciones silenciosas. | PENDIENTE |
| C28 | Estadísticas por revisar | Contrastar los 51 monstruos con estadísticas desconocidas mediante fuentes y decisiones documentadas. | PENDIENTE |
| C29 | Disponibilidad y reglas por formato | Completar pools, fuentes fechadas, Skills/desbloqueos/Legend y reglas particulares anunciadas. | PENDIENTE |
| C30 | Accesibilidad completa del flujo | Cerrar evaluación de teclado, foco, contraste y tecnologías de asistencia del flujo admitido. | PENDIENTE |
| C31 | Dispositivos físicos | Registrar pruebas en equipos reales; la emulación y los tres motores no sustituyen esa evidencia. | PENDIENTE |
| C32 | Puntuación provisional e importador | Mantener puntuación estructural claramente provisional e importador de resultados reales; no exigir calibración que el usuario dejó provisional. | VERIFICADO EN SU ALCANCE OPERATIVO |

## Pendientes y puntuación

Siguen pendientes las **98 identidades heredadas**, las estadísticas de **51 monstruos** y **32 propuestas**, además de fuentes fechadas para disponibilidad, pools, Skills, desbloqueos, Legend y reglas particulares de formato. C30 y C31 requieren evaluación real con tecnologías de asistencia y experiencias registradas en equipos físicos. Las plantillas, la emulación y los estados `NOT_RUN` no cierran esos criterios. La puntuación sigue estructural y **provisional por decisión del usuario**; su etiquetado e importador satisfacen C32 y no requieren una calibración competitiva externa para este cierre.

Las fuentes nuevas no justifican reemplazos por similitud de nombres ni convierten metadatos técnicos en disponibilidad oficial. Las correcciones de datos y las restricciones importadas mantienen identidad y procedencia propias. Los trabajos adicionales del simulador siguen siendo ampliaciones de perfiles concretos, no requisitos de un simulador universal.

## Evidencia y reproducción

`evidence/release-acceptance.json` vincula esta aceptación; `evidence/project-criteria.json` conserva las 32 definiciones. Los informes, hashes y ámbitos están en [el índice de evidencia](../evidence/README.md).

```sh
python3 tools/build.py
node tests/catalog_runtime_updates.cjs
node tests/catalog_updater.cjs
node tests/banlist_updates.cjs
node tests/app_updates.cjs
node tests/updates_manager.cjs
python3 tests/release25_browser.py
python3 tests/run_all.py --no-build
python3 tests/compatibility_browser.py --require-cross-browser
```

Estos comandos permiten reproducir las comprobaciones; las pruebas publicadas corresponden a sus bytes y registros concretos. La [documentación R24 aceptada](../evidence/history/revision24-accepted/docs/ESTADO_PROYECTO.md) mantiene sus bytes originales, resultados y limitaciones. No se atribuyen sus 95 grupos al HTML modificado de R25.
