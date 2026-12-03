# Revisión de datos R27

R27 conserva la entrega en un solo `Analizador_YuGiOh.html`. El catálogo contiene 21.986 registros; las mejoras documentadas aquí no incorporan efectos nuevos ni convierten fuentes técnicas en certificaciones oficiales. La puntuación competitiva sigue siendo estructural y provisional por decisión del usuario.

## Estadísticas revisadas

Se contrastaron los 51 monstruos que carecían de estadísticas con siete bases históricas fijadas por commit, tamaño, SHA-256 y objeto Git. La revisión comprueba los bytes SQLite y consulta los passcodes originales. Exige el mismo tipo completo de carta y conserva el nombre, texto, fuente, identificadores y valores conocidos.

En 48 registros fue posible completar 144 campos: ATK, DEF o marcadores Link y nivel empaquetado. La procedencia se identifica como **estadísticas históricas secundarias revisadas**. No se promueve el registro a identidad cotejada con la fuente principal, no se certifica su disponibilidad y no se habilitan automáticamente perfiles de reglas.

Tres registros conservan valores desconocidos:

| Passcode | Motivo |
| --- | --- |
| 100000620 | Las fuentes históricas discrepan en ATK/DEF. |
| 101111010 | La evidencia encontrada no conserva el tipo completo original. |
| 101111011 | La evidencia encontrada no conserva el tipo completo original. |

Los detalles, fuentes examinadas y decisiones están en [la revisión completa](../src/data/review/revision27/historical-statistics-review.json). Los 20 registros inválidos ajenos a estos objetivos, observados en dos bases históricas, no se importan; la revisión conserva su diagnóstico y no confunde esas observaciones con cartas adicionales revisadas.

## Identidades y propuestas

El diagnóstico incorpora decisiones técnicas documentadas para las 98 identidades heredadas y las 32 propuestas anteriores. Conserva los 33 candidatos registrados, incluida la propuesta ambigua que tiene dos. Permite consultar y exportar la revisión sin elegir correspondencias ni sustituir passcodes.

La clasificación conserva 37 identidades no oficiales, 40 passcodes de prerelease obsoletos y 21 Tokens o registros ajenos a la construcción ordinaria. Hay **cero migraciones, cero decisiones humanas registradas y cero identidades oficiales resueltas**. Completar esta revisión documental no equivale a resolver la identidad de las 98 cartas.

Los contadores actuales separan las 98 incidencias de identidad, tres estadísticas aún desconocidas y 32 propuestas: 133 incidencias, que pueden referirse a una misma carta. El expediente original conserva sus 181 incidencias y 51 estadísticas desconocidas. Una revisión anterior no se atribuye silenciosamente a un catálogo distinto.

## Rush Legend

La revisión contrasta 1.200 registros Rush conservados en el catálogo, incluidos 43 con la marca técnica Legend, con una base CDB y fuentes de referencia fijadas. La referencia Lua contiene 137 IDs; no se importan todos como cartas nuevas.

La comprobación técnica contempla un monstruo Legend entre Main y Extra, una Mágica Legend y una Trampa Legend en Main. Detecta declaraciones incompatibles y conserva estados pendientes cuando no hay evidencia aplicable. Esta evidencia no acredita una fecha efectiva, disponibilidad oficial, Skills ni el formato digital Rush de Duel Links. Las fuentes y sus límites están en [el expediente Legend](../src/data/review/revision27/format-sources/rush-legend-evidence.json).

## Copias y actualización

Una copia que referencia únicamente la base incorporada de R26 puede resolverse a la base de este HTML, después de comprobar su identidad. Una copia que contiene un catálogo antiguo completo conserva sus valores originales al recuperarse: puede mostrar 51 estadísticas desconocidas hasta instalar una actualización validada.

La actualización puede incorporar los 48 registros revisados cuando coinciden todos sus campos de identidad y los valores estadísticos son desconocidos o exactamente los aprobados. Un conflicto no se corrige silenciosamente. La compatibilidad con copias anteriores no permite borrar cartas añadidas al catálogo activo; se conservan la validación previa, las transacciones y la reversión.

Si otra pestaña modifica el catálogo mientras se prepara una importación, o esta pestaña conserva una copia anterior, la importación se cancela y recupera los datos actuales. La comprobación del catálogo almacenado y el control de revisiones impiden que una pestaña desactualizada sobrescriba cartas añadidas desde otra.

La actualización de datos necesita que el HTML esté abierto, la opción correspondiente activada y acceso permitido a red y almacenamiento. Descargar una nueva versión del programa sigue ofreciendo un HTML verificado para guardar y abrir.

## Integridad y alcance pendiente

La huella del archivo JSON original y la de `JSON.stringify` en el navegador se declaran y verifican por separado. Python y JavaScript escriben de forma diferente un entero grande de la columna `race`, aunque su valor es exactamente representable. No se cambian esas cartas para forzar una huella coincidente; el build conserva los enteros originales y verifica ambas codificaciones.

Los criterios C27 y C28 describen revisiones documentadas. Su aceptación requiere además las comprobaciones de integración y la aceptación de esta entrega; no elimina las incertidumbres anteriores. C29, C30 y C31 siguen pendientes: fuentes completas de disponibilidad y reglas particulares por formato, evaluación con tecnologías de asistencia y pruebas en dispositivos físicos. [Estado y validación de la entrega](ESTADO_PROYECTO.md).
