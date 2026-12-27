# Analizador de barajas Yu-Gi-Oh

Esta rama contiene el **HTML de desarrollo con motor general TCG y OCG moderno**:
[descargar el archivo único sin comprimir](https://raw.githubusercontent.com/socramgns/MODERN/desarrollo/analizador-universal/Analizador_YuGiOh.html).

El botón existente **CALCULAR** analiza una mano declarada o muestrea una mano
física reproducible si está vacía. Desde las herramientas cerradas se puede
analizar una tanda de 2, 3, 5 o 10 manos con semilla, conservando la mano visible.
Se muestran hasta cinco líneas descubiertas, cada una con su mano y reproducción
nativa nueva. También se puede preparar un turno rival declarado, importar o
exportar su historia verificada y continuar de uno a tres turnos propios desde
el estado reconstruido. Conserva la disposición Alpha1285 y las funciones
anteriores. La puntuación competitiva sigue **provisional**.

El catálogo, los datos y los efectos se actualizan conjuntamente; el productor
programado de GitHub ya publicó paquetes reales. El HTML debe estar abierto y
tener permitida la actualización automática para instalarlos. La búsqueda está
acotada a las manos, órdenes y política rival declarados. Las muestras no estiman
probabilidades ni tasas de victoria y las líneas no se anuncian como las cinco
mejores posibles. Los pools técnicos TCG/OCG no certifican disponibilidad oficial
fechada; las otras ocho variantes aún requieren simulación y validación general.

Archivo de desarrollo 37.5: SHA-256
`ab47282ef28de6601fb9de9389600e5df6ccae83a2a166c69edb68ae261f39ac`,
32.210.212 bytes. Nueve suites de navegador aprobaron 184 comprobaciones sobre
ese archivo mediante HTTP local en Chromium. La prueba HTTPS instaló el paquete
real 1005 sin reconstruir el HTML. La apertura directa `file://` y los dispositivos
físicos siguen pendientes.
Véanse el [estado del motor general](docs/ESTADO_MOTOR_GENERAL.md), la
[aceptación del proyecto completo](docs/OBJETIVO_UNIVERSAL.md) y el
[recibo de construcción](docs/universal-validation/html-development-receipt.json).

## Entrega estable anterior R37

Entrega **2026.12-stable.37**: [HTML único sin comprimir](https://github.com/socramgns/MODERN/raw/b3761b831aa09d6e9eece3797e7d768ffb8067a8/Analizador_YuGiOh.html?download=1). Fuente `b3761b831aa09d6e9eece3797e7d768ffb8067a8`; build `03aaf3030afb72fee0674b044dafafb4fa42c75a8921b1ddcaa7da2407d0d6da`; SHA-256 `48c30c04ab56b5eca49085dfec63da93857e4246b505fb91023f3c4d163b3d53`; 9,496,248 bytes.

Se conserva la distribución Alpha1285 y la posición de sus objetos visuales: nueve botones principales de formato; herramientas adicionales y Traditional en ⚙. Sólo se muestran reproducciones actuales verificadas por el motor. La escala T0–T3.5 sigue visible como provisional. Spark, Spirit, Blackout y Droll conservan sus costes, límites, búsqueda y replay.

Mirrorjade ofrece activar o declinar su efecto opcional después de terminar la cadena que causó una salida física admitida. Exige que haya sido Invocado por Fusión en el campo de su propietario y llegue al Cementerio o destierro boca arriba. La activación admite las respuestas revisadas, sin devolver costes ni usos. Si resuelve, programa la destrucción de los monstruos rivales actuales en la End Phase de ese turno; esa destrucción no inicia otra cadena. No se inventa un límite por turno para este efecto. Se conserva la programación histórica de la ruta atómica de destierro, sin duplicarla.

El [CI exacto](https://github.com/socramgns/MODERN/actions/runs/50584630865) supera **141/141 grupos**, conservando los 136 comandos de R36 y añadiendo tres, además de sintaxis e integridad. Las nuevas pruebas tienen 29 casos de modelo y 24 comprobaciones de Mirrorjade en el HTML y 14 de la integración de Albaz. La referencia visual conserva 67 comprobaciones. El diagnóstico comprueba 14 casos en cada uno de Chromium, Firefox y WebKit y la apertura local en los tres. También se verifican el build aislado, proveedores reales, los bytes publicados y ocho controles de descarga R36→R37. El informe remoto completo no se descargó; su hash anunciado no se recomputó.

El motor conserva seis familias TCG parciales y procedimientos finitos; no simula todos los efectos del catálogo. El inventario registra 57 IDs explícitos, 129 asociaciones carta/acción, 55 adaptadores de prioridad y 35 ejemplos. El catálogo incorporado conserva 21.986 registros, 21.888 cotejados técnicamente y 98 identidades heredadas pendientes; las tres estadísticas desconocidas pertenecen a esas 98 identidades. Las nuevas fuentes por CID no autorizan transferir valores a otro passcode.

Hay **29 de 32 criterios** de alcance registrados verificados; ese recuento no mide porcentaje global, esfuerzo, tiempo ni cobertura de todo el juego. C29 sigue pendiente por inventarios oficiales fechados y mapas de identidad, impresión, región, plataforma, Skills, desbloqueos, Legend y contextos históricos. C30 requiere uso real de tecnología de asistencia y C31 pruebas en equipos físicos identificados. Sus tres flujos, 27 tareas CSV y 16 indicaciones siguen NOT_RUN. La puntuación competitiva permanece **provisional** por decisión del usuario; el importador de resultados reales está preparado.

Las actualizaciones de datos requieren el HTML abierto, la opción activada, red y almacenamiento. Catálogo usa un TTL de 24 horas y listas/versión de seis horas; Traditional se deriva de TCG y se consultan TCG, OCG y GOAT. Actualizar datos o textos no implementa efectos. Una actualización del programa descarga otro HTML verificado que el usuario guarda y abre. La búsqueda acotada y sus continuaciones con prefijo validado no prueban enumeración ni optimalidad global. Las comprobaciones automatizadas no certifican todos los orígenes file, lectores ni equipos físicos.

[Estado](docs/ESTADO_PROYECTO.md) · [Cambios R37](docs/CAMBIOS_REVISION37.md) · [Alcance](docs/ALCANCE_COMBOS.md) · [Datos R37](docs/REVISION_DATOS_FORMATOS_R37.md) · [Evidencia](evidence/README.md)
