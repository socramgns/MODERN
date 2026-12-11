# Correcciones de construcción y teclado · R30

La revisión mantiene el HTML único y la puntuación estructural provisional.

- El editor permite Skills en el Side de Speed Duel, conforme a la política ya incorporada. Conserva separada la Skill activa. Los demás formatos mantienen sus restricciones; una Skill de Side importada en TCG puede eliminarse para corregir la baraja.
- Cambiar una cantidad conserva los campos de evidencia de la identidad y la posición de la fila. La edición explícita de un passcode repetido conserva una sola fila con la cantidad elegida.
- Las filas que permanecen en la tabla conservan su nodo. Un refresco no interrumpe el foco ni confirma involuntariamente una cantidad que se está escribiendo. Eliminar una fila dirige el foco a la siguiente, a la anterior o al selector de zona.
- Las cartas del catálogo y de la baraja visual tienen controles de detalles nombrados y accesibles por teclado. Enter y Espacio activan una vez; Espacio no desplaza la página. Los botones de añadir conservan el foco tras reconstruirse el catálogo y respetan un cambio deliberado de foco.
- Los filtros y el botón de búsqueda de la base de cartas pueden invocar su función de renderizado. Se corrige el error `renderDB is not defined` de sus manejadores HTML.

Las nuevas regresiones están en `tests/side_skills_editor_r30.py` y `tests/card_keyboard_r30.py`. El runner conserva los 121 comandos anteriores con sus argumentos y orden y añade estos dos; sintaxis e integridad completan 125 grupos. Los resultados aceptados se registrarán por compilación y SHA-256, sin trasladar los resultados de R29 a esta revisión.

C29, C30 y C31 siguen pendientes: inventarios y reglas completos por formato, uso real de tecnología de asistencia y equipos físicos. Las comprobaciones automatizadas de teclado y los datos sintéticos de construcción no cierran esos criterios. No se amplía el catálogo ni el inventario de efectos del motor.
