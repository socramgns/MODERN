# Cancelación de actualizaciones · revisión 28.3

El botón de cancelación detiene la operación de actualización y evita que una respuesta tardía se convierta en una descarga del programa o en una nueva instalación de datos. Se mantiene el HTML único, sin instalación automática de código.

## Cambios de comportamiento

- La descarga del nuevo HTML usa la misma señal de cancelación que el coordinador. Una operación cancelada no devuelve bytes, un Blob o una confirmación de descarga verificada para que la interfaz los ofrezca al usuario.
- Los clientes de listas y catálogo comprueban la cancelación durante la consulta, lectura y validación, incluyendo candidatos conservados en memoria. Las listas no recurren a otra fuente como respuesta a una cancelación.
- Las instalaciones de listas y catálogo comprueban la señal antes de enviar la escritura persistente. Si la escritura ya comenzó, completan la publicación de su resultado y lo identifican como un cambio que llegó a guardarse. No inventan una restauración ni deshacen cambios posteriores de otra pestaña.
- Si una nueva propuesta de catálogo se cancela antes de guardarse, se conserva la propuesta anterior que seguía pendiente de aplicar.
- Cuando dos consumidores comparten una consulta, cancelar el segundo detiene su espera y no cancela la operación del propietario. La respuesta cancelada no contiene el candidato ni afirma que otro consumidor conservó o restauró su estado.
- Se liberan controladores y escuchas de cancelación al terminar. Un reintento correcto muestra que el HTML está preparado para descargar, en lugar del mensaje de una cancelación anterior.

El mensaje visible explica: «Operación cancelada. Los cambios que ya estaban guardados se mantienen». Cancelar no equivale a restaurar todo el historial de actualizaciones.

## Verificación y alcance

Las regresiones usan módulos reales con fuentes de transporte controladas y almacenamiento de prueba, y comparan los estados anteriores y posteriores. Se conservan contrapruebas que reproducen los fallos de la versión anterior. La prueba de interfaz retiene una petición real del navegador, pulsa el botón de cancelación y ofrece después un cuerpo válido; comprueba que no haya descarga, cambio de almacenamiento, baraja o catálogo.

Las pruebas del HTML compilado y la aceptación remota tienen sus recibos separados; este documento no las declara aprobadas por sí solo. Los comandos obligatorios anteriores y sus argumentos se conservan: 117 comandos y dos invariantes, 119 grupos en el runner completo.

Esta revisión conserva las correcciones de [fechas, eventos e identidad](REVISION_FORMATOS_R28.md) y el [contraste TCG fechado](REVISION_DATOS_R28_2.md). No amplía los efectos de cartas implementados ni certifica disponibilidad, reglas de todos los formatos, tecnologías de asistencia o dispositivos físicos. C29, C30 y C31 siguen abiertos. La puntuación competitiva continúa provisional por decisión del usuario.
