# Estado del proyecto · revisión 28

R28 está en verificación. Corrige la validación de fechas, la declaración sin lista general y las fuentes de eventos Speed Duel; incluye una plantilla y mantiene recuperables las sesiones anteriores. [Uso y alcance](REVISION_FORMATOS_R28.md). No cierra C29, C30 ni C31 ni modifica la estimación global. Los resultados aceptados siguientes corresponden a R27 hasta completar la verificación de R28.

**R27 aceptada en su alcance operativo.** [Descargar el HTML sin comprimir](https://github.com/socramgns/MODERN/raw/d85d235fd2dd1aa40ba7eb80607492d32311efeb/Analizador_YuGiOh.html?download=1) · [CI remoto](https://github.com/socramgns/MODERN/actions/runs/47178813318). Build `32bf641f5ecfc91f1fcbec6d1be6e31f1cf849f6bc2c90f1978d3d6acafd4c12`; SHA-256 `5824aebacec17c8f4cc3fa3d64cf165d5f37564af3435e83047227a5cb0893e5`; **9.311.159 bytes**, **145 archivos JavaScript** y **32 ejemplos**.

El catálogo conserva **21.986 registros**, con 21.888 cotejados con las fuentes técnicas fijadas y **98 identidades heredadas sin confirmar**: 37 no oficiales, 40 passcodes de prerelease obsoletos y 21 Tokens o registros ajenos a la construcción ordinaria. R27 documenta las 98 identidades y 32 propuestas sin migraciones, selecciones automáticas ni decisiones humanas. Las **48 cartas con 144 campos completados** usan evidencia histórica secundaria por ID y tipo completos; **tres registros conservan estadísticas desconocidas**. La disponibilidad y la identidad oficial no se certifican ni se promueven por disponer de esos valores.

La evidencia Rush comprueba 1.200 registros conservados, incluidos 43 Legend, frente a una referencia técnica de 137 IDs. No autentica una fecha efectiva, disponibilidad oficial, Skills o el formato digital Rush de Duel Links. [Revisión de datos R27](REVISION_DATOS_R27.md).

Se mantiene el motor de seis familias registradas, 56 cartas con 123 asociaciones de acciones específicas, perfiles genéricos de Normales y 32 ejemplos. Los costes, límites, prioridad, historial y reproducción conservan el alcance documentado. La puntuación continúa estructural y provisional y el importador de resultados reales satisface C32 por acuerdo del usuario.

## Validación y entrega

El commit aceptado de R27 es `d85d235fd2dd1aa40ba7eb80607492d32311efeb`. [CI remoto](https://github.com/socramgns/MODERN/actions/runs/47178813318): **115/115 grupos** (113 comandos, más sintaxis y conservación del HTML). Se conservaron los 106 comandos de R26, sus argumentos y orden, y se añadieron siete. El resumen compacto observado vincula commit, ejecución, build y SHA-256. Las puertas de arranque de Chromium, Firefox y WebKit, compatibilidad estricta y publicación terminaron correctamente. No se descargó el informe remoto completo ni se recomputó su hash anunciado. Los bytes del feed se verificaron mediante una descarga HTTPS separada.

La GUI local pasó **36/36 comprobaciones** sobre estos bytes, con IndexedDB nativo, descargas y dos pestañas. Se verificó que una pestaña desactualizada no borra identidades añadidas por otra. La prueba de contexto pasó **20/20**, manteniendo las 18 comprobaciones anteriores y añadiendo dos controles de desconexión nativa. Los resultados focales de fuente y los del CI tienen ámbitos independientes y no se suman como una única batería.

El [índice de evidencia](../evidence/revision27/index.json) conserva la ejecución CI anterior fallida y las correcciones sin reinterpretarlas como éxitos. El intento local amplio previo al guard tuvo 63/64 grupos; la aserción restante de un fixture de otro contexto VM se corrigió y pasó 28/28 aisladamente. Ese intento corresponde a un build anterior y no acepta este HTML. Las puertas del CI final son las que aceptan los 115 grupos de la entrega.

## Avance y pendientes

La revisión documentada satisface C27 y C28 en su alcance operativo: **29 de 32 criterios (90,625 %)**, con **C29, C30 y C31 pendientes**. Ese cociente cuenta criterios y no mide esfuerzo, tiempo restante ni cobertura de todo el juego. La estimación global de ingeniería permanece en **aproximadamente 85 %**, con intervalo orientativo **80–90 %**. Es un juicio de madurez del analizador de alcance declarado y no se recalcula a partir del número de pruebas aprobadas.

C27 cierra una revisión técnica documentada de identidades y propuestas, con cero identidades oficiales resueltas, cero migraciones y cero decisiones humanas. C28 cierra el contraste documentado de los 51 casos originales: 48 con valores históricos aplicables y tres exclusiones que permanecen desconocidas. Ningún cierre documental convierte esas incertidumbres en certificaciones oficiales.

Faltan fuentes completas y fechadas de disponibilidad y reglas por formato (C29), evaluación real con tecnologías de asistencia (C30) y evidencia de dispositivos físicos (C31). Hay diez políticas de construcción y tres proveedores automáticos de listas revisados; no se declara soporte de fuentes equivalente para todos los formatos. [Pendientes y pasos concretos](ANALISIS_PENDIENTES_REVISION27.md).

## Actualización

La base funciona sin conexión. La comprobación automática necesita el HTML abierto, la opción activada y acceso permitido a red y almacenamiento. El TTL es de 24 horas para catálogo y seis horas para listas y versión del HTML; los datos se conservan en IndexedDB con validación, transacciones, control de revisiones y reversión. Se consultan cinco CDB y los nuevos IDs se añaden automáticamente sólo desde `cards.cdb`; nuevas identidades Rush, Skills y no oficiales no se importan solas. Descargar datos no implementa efectos nuevos. La descarga del programa ofrece un HTML comprobado para guardar y abrir; no sobrescribe ni ejecuta automáticamente el archivo nuevo. Las condiciones de persistencia, CORS y acceso de red dependen del navegador y del origen, incluido `file://`.

La apertura local verificada en CI y las comprobaciones mediante HTTP no acreditan actualización remota desde cualquier origen de archivo, tecnología de asistencia ni equipo físico. R26 conserva [sus documentos y evidencias originales](../evidence/history/revision26-accepted/archive-manifest.json).

[Análisis global detallado y método](ANALISIS_GLOBAL_REVISION27.md).
