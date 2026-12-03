# Avance del analizador de barajas · evaluación de producto R27

Al 3 de diciembre de 2026, la estimación prudente del producto completo, dentro de su alcance actual, sigue siendo **aproximadamente 85 %, con un margen orientativo de 80–90 %**. El número exacto comprobable es otro: **27 de 32 criterios aceptados, equivalentes al 84,375 %**. R27 permite proponer el cierre de dos revisiones documentadas y llegar a **29 de 32, o 90,625 %**, después de aceptar correctamente la entrega. Ese cociente no representa el porcentaje global del programa ni el trabajo o tiempo restante.

Esta lectura corresponde al commit `1c6966bdbf6d23f9abee2038cfd4ad05f25b74cb`, build `6f85bc0bf4f5d84f86ee4484982ac47c938b0bf1d2339add069114b97639d308`, HTML SHA-256 `7ad20e8ee987d7a85e944277efd6b89133a9012d2aa38c741b8cbafe4f929bf9`, de 9.311.159 bytes. No se modificó el repositorio ni el HTML durante esta auditoría.

## La entrega nueva todavía requiere reparación y aceptación

El [CI real de R27](https://github.com/socramgns/MODERN/actions/runs/47018775955) ejecutó los 115 grupos previstos. Su resumen vinculado al commit y al HTML informa **112 aprobados y tres fallidos**: `unresolved_source_audit`, `catalogue` y `context_in_browser`. El build del informe coincide con el entregable; este no es un resultado de otra revisión. No se descargó el informe remoto completo y no se presentan sus filas individuales como revisadas.

Esos fallos deben diagnosticarse y corregirse sin retirar los controles. Después deben pasar la batería completa, las puertas entre navegadores y el trabajo de publicación, y comprobarse por descarga los bytes del feed. Hasta entonces, la última aceptación registrada sigue siendo R26. Las pruebas locales satisfactorias —incluidas las 36 comprobaciones de interfaz de R27 y los controles de recuperación entre pestañas— respaldan avances concretos, pero no sustituyen la aceptación completa pendiente.

## Lo que ya está construido

| Área | Capacidad comprobable | Límite actual |
| --- | --- | --- |
| Entrega | Un HTML con catálogo, cálculo, motor y parser SQLite incorporados. | El navegador determina las condiciones de archivo local, descargas, red y almacenamiento. |
| Editor | Construcción Main, Extra, Side y Skills; importación/exportación y conservación de cantidades. | Hay diez políticas de construcción; eso no significa diez simuladores de duelo completos. |
| Análisis | Estadísticas, probabilidades de manos, muestreo, búsqueda acotada, estados físicos y replay. | Una búsqueda incompleta o un efecto desconocido conserva incertidumbre y no demuestra un óptimo general. |
| Laboratorio | Seis familias de rutas TCG y 32 ejemplos, con perfiles revisados de costes, usos, zonas, prioridad, SEGOC, batalla, Xyz, Péndulo y robos inciertos. | Las recetas, acciones, respuestas y objetivos están registrados expresamente; no se interpreta cualquier texto de carta como una regla ejecutable. |
| Datos | 21.986 registros, de los que 21.888 están cotejados con la fuente técnica principal. | La fuente es técnica y secundaria; el cotejo no certifica disponibilidad oficial ni todos los efectos. |
| Actualización | Descarga de datos técnicos, controles de integridad, persistencia, recuperación y descarga verificada de un nuevo HTML. | Opera con el HTML abierto, opción activada y acceso permitido a red y almacenamiento. Guardar y abrir el nuevo programa sigue siendo una acción del usuario. |
| Puntuación | Puntuación estructural claramente provisional e importador de resultados reales. | No se presenta como tasa de victoria. La calibración competitiva externa dejó de ser un bloqueo por decisión explícita del usuario. |

El inventario ejecutado de `coverage.js` contiene **56 IDs con 123 asociaciones de acción explícitas**. Incluye acciones que exigen otros perfiles registrados y no equivale a cobertura completa de esas cartas. Además existen procedimientos genéricos para Normales y usos pasivos admitidos. Por eso no es válido dividir 56 entre 21.986 para calcular la cobertura del juego. Tampoco es válido considerar que 21.986 cartas de catálogo tienen todos sus efectos implementados.

## Ganancia real de R27

La revisión examinó los **51 monstruos** antes marcados con estadísticas desconocidas contra siete bases históricas fijadas por commit e integridad. Permitió completar **144 campos de 48 cartas** conservando passcodes, tipo completo, nombres, texto, fuente y valores conocidos. Eso recupera datos concretos; no añade perfiles de efectos ni transfiere una identidad por coincidencia de nombre.

Tres registros permanecen desconocidos: `100000620` presenta valores históricos contradictorios de ATK/DEF; `101111010` y `101111011` carecen de evidencia que conserve exactamente su tipo original. Mantenerlos desconocidos es una decisión documentada, no un cero inventado.

Las **98 identidades heredadas y las 32 propuestas** tienen decisiones técnicas documentadas. Se conservan 33 candidatos, incluida una propuesta con dos posibilidades. Continúan **cero identidades oficiales resueltas, cero decisiones humanas registradas y cero migraciones**. Las clases siguen siendo 37 registros no oficiales, 40 de prerelease obsoletos y 21 Tokens o assets no admitidos como cartas ordinarias. Los tres tipos de incidencia pueden referirse a una misma carta; sumar 98 + 3 + 32 produce 133 incidencias, no 133 cartas diferentes.

Rush Legend incorpora comprobación técnica de **1.200 registros conservados y 43 marcas Legend**, contrastadas con las fuentes fijadas y una referencia Lua de 137 IDs. No importa automáticamente todos los IDs de esa referencia. El límite técnico revisado es un monstruo entre Main y Extra, una Mágica y una Trampa en Main. Esto no acredita fecha efectiva, disponibilidad oficial, Skills ni el formato digital Rush de Duel Links.

También se corrigió un riesgo previo de pérdida de cartas al importar desde una pestaña desactualizada. El nuevo control compara el catálogo duradero con el que validó la pestaña y mantiene la comprobación de revisiones al escribir. Las pruebas independientes cubren cambios anteriores a la importación, durante la validación y después de leer la revisión. La interfaz de dos pestañas comprobó que se conservan las cartas nuevas y no se reescriben datos ni revisiones al rechazar la importación.

## Qué falta, en orden de trabajo

1. **Cerrar la entrega R27.** Resolver los tres grupos fallidos, ejecutar la batería completa con el mismo alcance, comprobar los tres motores y el archivo local, publicar y verificar el feed, y actualizar los documentos y recibos al HTML realmente aceptado. El resultado inicial fallido debe conservarse como historial.
2. **Completar disponibilidad y reglas particulares de formato (C29).** Hay tres proveedores automáticos de restricciones revisados: TCG, OCG y GOAT. Los otros siete formatos no disponen de ese proveedor revisado. Faltan fuentes auténticas vinculadas a versión, región y fecha para pools, Skills, desbloqueos, impresiones Speed Duel, eventos y periodos históricos, además de los límites declarados de las reglas particulares. Una lista de restricciones y un catálogo técnico no suministran toda esa información.
3. **Evaluar accesibilidad con uso real de tecnologías de asistencia (C30).** Ya hay controles automáticos de teclado, foco, ARIA, contraste y tamaños. Falta operar los flujos completos con lector de pantalla u otra tecnología, registrar lo anunciado realmente, revisar texto y gráficos, ampliación y reflujo, y cubrir también las funciones nuevas de pools, actualizaciones, recuperación e identidades. Una captura ARIA o una prueba automatizada no acredita ese uso.
4. **Registrar pruebas en dispositivos físicos (C31).** Falta evidencia revisada de equipos y navegadores reales, incluidos apertura local, importación, juego/replay, exportación, guardado, reapertura, descargas, actualización y persistencia. Deben registrarse build, SHA, sistema, navegador y equipo; la emulación móvil y una máquina remota no sustituyen un teléfono físico ni Safari/VoiceOver reales.
5. **Conservar las incertidumbres de identidad y estadísticas.** Cuando aparezcan fuentes suficientes, podrán resolverse más identidades y los tres valores pendientes sin sustituciones silenciosas. El cierre documental C27/C28 no debe transformarse en una afirmación de resolución oficial.
6. **Ampliar el laboratorio si se desea analizar cualquier baraja por sus efectos.** Harían falta más perfiles de cartas y familias, efectos, activaciones, objetivos, costes, límites, cadenas, ventanas y replay. Ese alcance es mucho mayor que terminar el analizador actualmente declarado. No existe una medición defendible que convierta el 85 % del producto actual en cobertura del juego completo.

## Cómo interpretar el porcentaje

La opinión de madurez conserva los pesos anteriores: editor/interfaz 20 %, análisis y laboratorio admitido 20 %, datos/formatos 20 %, actualización 25 % e integración/validación real 15 %. La nueva evidencia permite valorar ligeramente mejor los datos y la recuperación, pero las fuentes por formato y las pruebas de uso real siguen abiertas, y el CI actual ha fallado.

Un intervalo auxiliar explícito de madurez —95 para editor, 90 para análisis, 78–82 para datos, 82–87 para actualización y 75–80 para validación— produce **84,35–87,15** al ponderar. Es un juicio de ingeniería, no un instrumento que mida décimas de terminación; se comunica redondeado como **alrededor del 85 %, con margen de 80–90 %**. No permite afirmar que reste exactamente el 15 % del trabajo ni estimar una fecha de finalización.

El **90,625 %** condicional significa que se habrían cerrado 29 filas de un listado de 32. C27 pide revisión documentada de identidades y propuestas; C28 pide contraste documentado de los 51 casos estadísticos. Pueden cumplirse preservando 98 identidades sin confirmar y tres estadísticas desconocidas. Las filas no pesan igual, de modo que las tres restantes pueden concentrar una parte importante del esfuerzo.

Hay una discrepancia documental que debe corregirse al cerrar la entrega: los documentos canónicos conservan R26 y una estimación antigua cercana al 80 %, mientras la auditoría global externa posterior de R26 ya propuso el 85 %. Esta evaluación no inventa un salto de 80 a 91; mantiene separados el juicio de madurez, el listado operativo y las pruebas de la entrega.

Los datos, anclas y fuentes de esta evaluación están en [assessment.json](assessment.json); el dictamen independiente de C27–C32 está en [criteria-literal.json](criteria-literal.json).
