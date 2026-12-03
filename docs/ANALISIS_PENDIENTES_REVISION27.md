# Pendientes del analizador · revisión 27

La revisión documentada satisface C27 y C28 en su alcance operativo: **29 de 32 criterios (90,625 %)**, con **C29, C30 y C31 pendientes**. Ese cociente cuenta criterios y no mide esfuerzo, tiempo restante ni cobertura de todo el juego. La estimación global de ingeniería permanece en **aproximadamente 85 %**, con intervalo orientativo **80–90 %**. Es un juicio de madurez del analizador de alcance declarado y no se recalcula a partir del número de pruebas aprobadas.

La entrega aceptada corresponde a `d85d235fd2dd1aa40ba7eb80607492d32311efeb`, build `32bf641f5ecfc91f1fcbec6d1be6e31f1cf849f6bc2c90f1978d3d6acafd4c12` y HTML SHA-256 `5824aebacec17c8f4cc3fa3d64cf165d5f37564af3435e83047227a5cb0893e5`. [Descargar HTML sin comprimir](https://github.com/socramgns/MODERN/raw/d85d235fd2dd1aa40ba7eb80607492d32311efeb/Analizador_YuGiOh.html?download=1) · [CI de 115 grupos](https://github.com/socramgns/MODERN/actions/runs/47178813318). No es necesario instalar CLI o backend para utilizar el analizador.

## C29 · Fuentes, disponibilidad y reglas por formato

Hay diez políticas de construcción y proveedores automáticos revisados de restricciones para TCG, OCG y GOAT. Faltan fuentes completas y fechadas aplicables a los demás ámbitos anunciados y evidencia suficiente de pools, Skills, desbloqueos, eventos y reglas particulares. La marca Legend técnica de R27 no autentica disponibilidad ni fecha efectiva, y no se traslada automáticamente a Duel Links Rush.

El siguiente cierre requiere una matriz de formatos con fuente, jurisdicción, fecha y versión; verificar sus bytes y límites; incorporar los datos mediante los contratos de revisión existentes; y probar casos admitidos, rechazados y pendientes, además de recuperación sin conexión. Las fuentes comunitarias, un hash válido o una fecha de consulta reciente no acreditan por sí solos vigencia oficial.

## C30 · Evaluación completa con tecnologías de asistencia

Las pruebas automatizadas revisan teclado, foco, contraste, etiquetas y geometría dentro de su dominio. Falta operar el flujo completo con una tecnología de asistencia real, registrar versiones, tareas y resultados, corregir los problemas encontrados y revisar la evidencia. La lectura de un árbol ARIA o la emulación de pantalla no sustituye ese uso.

## C31 · Dispositivos físicos

Falta registrar uso real en equipos físicos, incluyendo apertura del HTML, editor, importación/exportación, cálculo, laboratorio, actualización y recuperación. Deben quedar identificados dispositivo, sistema, navegador, archivo y hash utilizados y fallos abiertos. Las pruebas en tres motores y dos pestañas automatizadas no sustituyen esa evidencia.

El [protocolo y plantilla manuales](PRUEBAS_MANUALES_ACCESIBILIDAD_DISPOSITIVOS_R23.md) ya están preparados. Importar una declaración válida no certifica automáticamente accesibilidad o dispositivo físico; requiere revisión de procedencia y alcance.

## Incertidumbres de datos conservadas

Las 98 identidades heredadas siguen sin confirmación de fuente actual y no se migran por coincidencia de nombre. Se documentaron 98 decisiones técnicas y 32 propuestas, conservando 33 candidatos. C27 cierra esa revisión documental y no convierte las decisiones automatizadas en decisiones humanas ni identidades oficiales resueltas.

C28 contrasta los 51 casos estadísticos originales con siete CDB históricas: 48 registros admiten 144 campos exactos por ID y tipo; 100000620 conserva valores desconocidos por conflicto histórico, y 101111010/101111011 por discrepancia del tipo completo. Ninguno se rellena por semejanza con otra carta. El catálogo mantiene 21.986 registros; la evidencia técnica no certifica todos sus efectos ni su disponibilidad.

## Alcance del 100 % operativo

Cerrar C29–C31 permitiría completar el listado operativo de 32 criterios después de revisar sus evidencias y regresiones. La madurez global se estima aparte: el 90,625 % de criterios no equivale al porcentaje de esfuerzo ni a cobertura universal del juego. Ampliar el motor desde seis familias registradas a los efectos de cualquier baraja constituye un alcance mucho mayor que las rutas y 32 ejemplos actuales.

La puntuación competitiva permanece provisional y el importador está disponible por acuerdo del usuario; la calibración con resultados reales no es un bloqueo añadido a C32. La entrega continúa siendo un HTML único y la actualización requiere el archivo abierto, acceso permitido a red/almacenamiento y guardar/abrir el nuevo HTML cuando se descarga una versión del programa.

## Validación de esta revisión

El commit aceptado de R27 es `d85d235fd2dd1aa40ba7eb80607492d32311efeb`. [CI remoto](https://github.com/socramgns/MODERN/actions/runs/47178813318): **115/115 grupos** (113 comandos, más sintaxis y conservación del HTML). Se conservaron los 106 comandos de R26, sus argumentos y orden, y se añadieron siete. El resumen compacto observado vincula commit, ejecución, build y SHA-256. Las puertas de arranque de Chromium, Firefox y WebKit, compatibilidad estricta y publicación terminaron correctamente. No se descargó el informe remoto completo ni se recomputó su hash anunciado. Los bytes del feed se verificaron mediante una descarga HTTPS separada.

La GUI final **36/36** y el contexto **20/20** aportan evidencia local del HTML exacto. El primer CI de R27 tuvo 112/115 y se conserva como fallo: dos comprobaciones esperaban el inventario anterior o carecían de WebCrypto en su fixture; la prueba de contexto iniciaba una consulta automática externa y ahora mantiene fijo el snapshot incorporado sin retirar sus 18 aserciones. Esa dependencia se observó, aunque el fallo concreto de contexto de aquel CI no se reprodujo localmente. La aceptación actual usa la ejecución final vinculada, sin borrar el resultado anterior.

[Estado](ESTADO_PROYECTO.md) · [Revisión de datos](REVISION_DATOS_R27.md) · [Índice de evidencia](../evidence/revision27/index.json).
