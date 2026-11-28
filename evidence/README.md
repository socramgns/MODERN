# Evidencia de la revisión 25.2

La aceptación corresponde al candidato inmutable `d7a7defabaf401ddbbcd09b07ecb1f59d1bcab49` y al [CI remoto](https://github.com/socramgns/MODERN/actions/runs/46089451794). Build `540027188937b0dce219a14f9584cab9484b7095e30e089530f76c59c12e502e`; SHA-256 del HTML `381b584ce6e5132890564d18fe652e8f5a656d7c297ab088acbb39c7ede1f300`; **8.609.847 bytes**, **141 archivos JavaScript** y **32 ejemplos**.

La aceptación completa procede del CI remoto: **104/104 grupos**, con 102 comandos más sintaxis y conservación del artefacto. Se observaron el resumen público compacto `R25_CI_RESULT`, vinculado al commit, ejecución, build y SHA-256, y los pasos obligatorios satisfactorios del trabajo de verificación. No se descargaron el informe remoto completo ni sus filas individuales; su hash anunciado no se presenta como recomputado sobre bytes descargados.

La puerta estricta exige al menos dos motores ejecutados y éxito en todos los ejecutados. Un paso obligatorio separado comprueba tres arranques reales —Chromium, Firefox y WebKit— y sus versiones. Estos resultados proceden del workflow versionado y sus estados remotos observados; no implican haber recuperado cada JSON individual de navegador.

El trabajo separado de publicación terminó correctamente. Una descarga HTTPS posterior comprobó por separado el manifiesto y el HTML del feed `actualizaciones/analizador-yugioh`, commit de feed `1ddff9ba5b74ac15a9ef8449d0ff3a0066172977`, con HTTP 200 y los mismos bytes, build, SHA-256 y commit de fuente aceptados. El éxito del trabajo y el recibo de descarga son evidencias distintas.

## Índice y vínculo exacto

| Documento | Qué acredita |
| --- | --- |
| [release-acceptance.json](release-acceptance.json) | Aceptación del candidato, artefacto, publicación, descarga real y ámbitos de verificación. |
| [project-criteria.json](project-criteria.json) | Las 32 definiciones originales: 27 verificadas y C27–C31 pendientes; 84,375 % exclusivamente del listado. |
| [remote-acceptance.json](remote-acceptance.json) y [observación R25](revision25/remote-ci/acceptance-observation.json) | Copias idénticas de la observación pública de ejecución y trabajos, estados obligatorios y `R25_CI_RESULT`. |
| [Manifiesto de build](revision25/build-manifest.json) | Build, SHA-256, tamaño e identidad de los datos incorporados. |
| [Descarga del candidato](revision25/local/candidate-download.json) | HTTP 200 con TLS validado y bytes exactos del HTML comprometido. |
| [GUI focal](revision25/local/gui-final-results.json) | 27 controles sobre el HTML exacto, sin inyección, con SQLite, IndexedDB, restauración, reversión, copias y descarga controlada. |
| [Fuente focal](revision25/local/source59-summary.json) | 59 grupos de modelos/fuente y publicador sintético local; fingerprint igual antes/después. No equivale a los 104 grupos completos del HTML. |
| [Recibo del feed](revision25/published-feed/receipt.json) | Descarga real posterior a publicación: manifiesto y HTML del feed inmutable, mismo commit de fuente, build, SHA-256 y tamaño aceptados. |
| [Archivo R24](history/revision24-accepted/README.md) | Documentación R24 y registros aceptados conservados sin atribuir sus resultados al nuevo HTML. |

La comprobación focal GUI pasó **27/27** sobre el HTML exacto, sin inyección de fuente, con transporte controlado y almacenamiento real del navegador. La batería focal de fuente pasó **59/59 grupos** con igualdad del fingerprint antes y después. Son ejecuciones independientes: no se suman como una batería local completa de 104 grupos. La GUI no acredita por sí sola navegación `file://`, tecnologías de asistencia ni dispositivos físicos.

El resumen compacto declara grupos, fallos y vínculos; no contiene las filas individuales del informe remoto completo. Se conserva su SHA-256 anunciado como anuncio del workflow. El publicador local sintético comprueba contratos y fallos, pero no sustituye el trabajo remoto real ni la descarga HTTPS del feed.

## Alcance y límites

La auditoría actual de ingeniería sitúa el avance global alrededor del **80 %**, con intervalo orientativo **75–85 %**, para el analizador autoactualizable de alcance declarado. Es una estimación subjetiva con pesos y grados de madurez explícitos; no mide cobertura de todo el juego ni porcentaje de tiempo o esfuerzo restante. Es independiente de los 27/32 criterios operativos y no se recalcula automáticamente cuando una ejecución CI pasa.

Se conservan las 32 definiciones originales: **27/32 verificadas y C27–C31 pendientes**. El **84,375 %** cuenta únicamente esas filas operativas sin ponderar; no mide la terminación global del producto, todas las cartas o reglas, esfuerzo, tiempo restante ni una tasa de victoria.

Siguen pendientes las **98 identidades heredadas**, las estadísticas de **51 monstruos** y **32 propuestas**, además de fuentes fechadas para disponibilidad, pools, Skills, desbloqueos, Legend y reglas particulares de formato. C30 y C31 requieren evaluación real con tecnologías de asistencia y experiencias registradas en equipos físicos. Las plantillas, la emulación y los estados `NOT_RUN` no cierran esos criterios. La puntuación sigue estructural y **provisional por decisión del usuario**; su etiquetado e importador satisfacen C32 y no requieren una calibración competitiva externa para este cierre.

Los proveedores son fuentes técnicas secundarias. Las fechas mensuales de LFLists conservan su precisión y no inventan un día efectivo; la fecha de consulta no certifica vigencia oficial. GOAT conserva su lista blanca. Las fuentes sin proveedor revisado, los pools digitales, Skills, Legend y reglas de evento mantienen sus pendientes. Actualizar metadatos o restricciones no implementa efectos nuevos: los perfiles cuyo texto técnico cambió requieren revisión. El motor conserva búsquedas acotadas y perfiles registrados, sin optimalidad universal.

Los intentos de integración fallidos o incompletos conservan sus propios bytes, build y resultados. Los seguimientos solapados no se suman como casos independientes. La aceptación de R24 permanece vinculada a su HTML y sus 95 grupos; no se reetiqueta como una ejecución de R25. Las fuentes técnicas externas se procesan como datos; no acreditan rulings oficiales completos ni calibración competitiva.

## Comprobaciones adicionales de R25.2

El [índice suplementario](revision25/local/supplemental-validation-index.json) conserva la prueba real de actualización desde HTTP local, sus cuerpos y recibos; el bloqueo administrativo de navegación `file://` del Chromium local; la regresión de 23 controles con temporizador real y fuentes abortadas; y el método subjetivo de estimación global. Cada resultado mantiene su ámbito y sus bytes originales. La apertura por archivo de Firefox se verifica por separado en el CI; el éxito HTTP adicional no se atribuye a navegación local ni a dispositivos físicos.
