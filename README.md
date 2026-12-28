# Analizador de barajas Yu-Gi-Oh

Esta rama contiene el **HTML de desarrollo con motor general TCG Advanced,
TCG Traditional y OCG modernos**:
[archivo único sin comprimir](https://raw.githubusercontent.com/socramgns/MODERN/desarrollo/analizador-universal/Analizador_YuGiOh.html).

El botón existente **CALCULAR** analiza una mano declarada o muestrea una mano
física reproducible si está vacía. Las herramientas cerradas permiten analizar
2, 3, 5 o 10 manos con semilla sin sustituir la mano visible, preparar un turno
rival e importar o exportar historias verificadas para continuar de uno a tres
turnos propios. Se muestran hasta cinco líneas descubiertas, cada una con una
reproducción nativa nueva. Se conserva la disposición Alpha1285 y la puntuación
competitiva sigue **provisional**.

El modo opcional de comparación adversarial analiza un turno propio con ambas
barajas, manos, órdenes y semilla declarados. Maximiza el criterio observado
frente a las respuestas rivales y conserva su árbol de decisiones. Sólo un árbol
completo y su reproducción nueva acreditan el valor de ese escenario; agotar un
límite o encontrar un error deja ramas desconocidas. Muestra una rama principal
o ninguna si el criterio prefiere pasar, sin inventar un combo. Este modo no se
combina con tandas de manos ni acredita información oculta o estrategia universal.

El catálogo, los datos y los efectos se actualizan conjuntamente mediante un
productor programado en GitHub. El HTML debe estar abierto y permitir la
actualización automática para instalar paquetes compatibles. Los pools técnicos
y las restricciones declaradas no certifican disponibilidad oficial fechada;
las otras siete variantes requieren simulación y validación general. Ni las
muestras ni el criterio observado estiman tasas de victoria o las cinco mejores
jugadas posibles de cualquier baraja.

Archivo de desarrollo 37.6: SHA-256
`92984415249c2d42d780264d02cddb71b3a58dbf65f51aa93dca8c4ecf31dcfb`,
32.250.286 bytes. Once suites de navegador aprobaron 229 comprobaciones sobre
esos mismos bytes. El HTML instaló la revisión real 1006 por HTTPS y pasó sus
21 comprobaciones de actualización, incluidas en esas once suites.
La apertura directa `file://` y los dispositivos físicos siguen pendientes.
Véanse el [estado del motor general](docs/ESTADO_MOTOR_GENERAL.md), la
[aceptación del proyecto completo](docs/OBJETIVO_UNIVERSAL.md) y el
[recibo de construcción](docs/universal-validation/376/html-development-receipt.json).

## Entrega estable anterior R37

Entrega **2026.12-stable.37**: [HTML único sin comprimir](https://github.com/socramgns/MODERN/raw/b3761b831aa09d6e9eece3797e7d768ffb8067a8/Analizador_YuGiOh.html?download=1). Fuente `b3761b831aa09d6e9eece3797e7d768ffb8067a8`; build `03aaf3030afb72fee0674b044dafafb4fa42c75a8921b1ddcaa7da2407d0d6da`; SHA-256 `48c30c04ab56b5eca49085dfec63da93857e4246b505fb91023f3c4d163b3d53`; 9,496,248 bytes.

Se conserva la distribución Alpha1285 y la posición de sus objetos visuales: nueve botones principales de formato; herramientas adicionales y Traditional en ⚙. Sólo se muestran reproducciones actuales verificadas por el motor. La escala T0–T3.5 sigue visible como provisional. Spark, Spirit, Blackout y Droll conservan sus costes, límites, búsqueda y replay.

Mirrorjade ofrece activar o declinar su efecto opcional después de terminar la cadena que causó una salida física admitida. Exige que haya sido Invocado por Fusión en el campo de su propietario y llegue al Cementerio o destierro boca arriba. La activación admite las respuestas revisadas, sin devolver costes ni usos. Si resuelve, programa la destrucción de los monstruos rivales actuales en la End Phase de ese turno; esa destrucción no inicia otra cadena. No se inventa un límite por turno para este efecto. Se conserva la programación histórica de la ruta atómica de destierro, sin duplicarla.

El [CI exacto](https://github.com/socramgns/MODERN/actions/runs/50584630865) supera **141/141 grupos**, conservando los 136 comandos de R36 y añadiendo tres, además de sintaxis e integridad. Las nuevas pruebas tienen 29 casos de modelo y 24 comprobaciones de Mirrorjade en el HTML y 14 de la integración de Albaz. La referencia visual conserva 67 comprobaciones. El diagnóstico comprueba 14 casos en cada uno de Chromium, Firefox y WebKit y la apertura local en los tres. También se verifican el build aislado, proveedores reales, los bytes publicados y ocho controles de descarga R36→R37. El informe remoto completo no se descargó; su hash anunciado no se recomputó.

El motor conserva seis familias TCG parciales y procedimientos finitos; no simula todos los efectos del catálogo. El inventario registra 57 IDs explícitos, 129 asociaciones carta/acción, 55 adaptadores de prioridad y 35 ejemplos. El catálogo incorporado conserva 21.986 registros, 21.888 cotejados técnicamente y 98 identidades heredadas pendientes; las tres estadísticas desconocidas pertenecen a esas 98 identidades. Las nuevas fuentes por CID no autorizan transferir valores a otro passcode.

Hay **29 de 32 criterios** de alcance registrados verificados; ese recuento no mide porcentaje global, esfuerzo, tiempo ni cobertura de todo el juego. C29 sigue pendiente por inventarios oficiales fechados y mapas de identidad, impresión, región, plataforma, Skills, desbloqueos, Legend y contextos históricos. C30 requiere uso real de tecnología de asistencia y C31 pruebas en equipos físicos identificados. Sus tres flujos, 27 tareas CSV y 16 indicaciones siguen NOT_RUN. La puntuación competitiva permanece **provisional** por decisión del usuario; el importador de resultados reales está preparado.

Las actualizaciones de datos requieren el HTML abierto, la opción activada, red y almacenamiento. Catálogo usa un TTL de 24 horas y listas/versión de seis horas; Traditional se deriva de TCG y se consultan TCG, OCG y GOAT. Actualizar datos o textos no implementa efectos. Una actualización del programa descarga otro HTML verificado que el usuario guarda y abre. La búsqueda acotada y sus continuaciones con prefijo validado no prueban enumeración ni optimalidad global. Las comprobaciones automatizadas no certifican todos los orígenes file, lectores ni equipos físicos.

[Estado](docs/ESTADO_PROYECTO.md) · [Cambios R37](docs/CAMBIOS_REVISION37.md) · [Alcance](docs/ALCANCE_COMBOS.md) · [Datos R37](docs/REVISION_DATOS_FORMATOS_R37.md) · [Evidencia](evidence/README.md)
