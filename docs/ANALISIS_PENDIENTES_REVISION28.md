# Pendientes del analizador · revisión 28.3

R28.3 está aceptada en el alcance de [sus 119 grupos de CI](https://github.com/socramgns/MODERN/actions/runs/47571282375), build `68a54b8e81ff9e951183159f37bcfb817f4c186896e68f528901fff2bc2f3879`, HTML SHA-256 `31930d873ac0860040149b897840a080a93d23b93446393b7de60a1b05bd3dbe`, **9.328.672 bytes**. Se mantienen **29/32 criterios verificados**, **aproximadamente 85% global** y un rango orientativo **80–90%**. Esta revisión no cierra criterios nuevos ni mide el esfuerzo restante.

## Identidad y persistencia resueltas

R28.3 incorpora `noGeneralList:true` a la identidad de snapshots Speed Duel y publica correctamente la bandera en ambos sentidos. Conserva las identidades ordinarias; la compatibilidad legada exige comprobar previamente la integridad completa del slot o backup, invalida la frescura heredada y mantiene validación estricta para nuevas instalaciones. Lo acreditan 18 pruebas de modelo, 960 comparaciones independientes y tres comprobaciones nativas de persistencia, rollback y recarga incluidas en el flujo de navegador 18/18. [Plan implementado y evidencia](../evidence/revision28/remaining/snapshot-identity-plan.md).

Esa recuperación de metadatos no resuelve las 98 identidades de cartas heredadas sin confirmar ni realiza migraciones por semejanza de nombre.

## Cancelación del actualizador resuelta

Cancelar detiene las consultas, descargas y publicaciones que todavía no han enviado una escritura persistente. Se conserva la propuesta anterior cuando se cancela una nueva antes de guardarse; una respuesta tardía del programa no se ofrece como HTML descargable. Si una escritura ya comenzó, su resultado se completa y se comunica sin afirmar una restauración. La espera de otro consumidor puede cancelarse sin abortar al propietario de una consulta compartida. Estos controles no añaden criterios cerrados ni amplían la cobertura de efectos. [Contrato y pruebas](REVISION_ACTUALIZADOR_R28_3.md).

## C29: fuentes, disponibilidad y reglas por formato

Hay diez políticas de construcción y tres proveedores automáticos revisados de restricciones: TCG, OCG y GOAT. La [matriz detallada](../evidence/revision28/remaining/formats-matrix.md) distingue fechas declaradas, bytes conservados, inventarios faltantes y reglas de Skills, desbloqueos, Legend y eventos. Los enlaces registrados y los hashes válidos no demuestran actualidad o publicación oficial.

La aplicación exige eventos Speed Duel fechados, rechaza coerción de booleanos y contradicciones de fecha y conserva sesiones antiguas como pendientes. Faltan pools y reglas completos. TCG Traditional carece de un proveedor propio que garantice actualizarse automáticamente al refrescar TCG. La marca técnica Legend conservada requiere evidencia de disponibilidad, fecha efectiva y aplicabilidad digital en Duel Links Rush.

El contraste TCG del 4 de diciembre corrige la omisión de Perfectron Hydradrive Dragon limitada a 1, verifica 256 nombres (156/93/7) y conserva la captura histórica anterior. Se corrigieron también dos enlaces oficiales de referencia. Estos avances no cierran C29: los dos IDs técnicos de esa carta permanecen ambiguos y no se acreditan pools ni reglas completas. [Revisión de datos](REVISION_DATOS_R28_2.md).

## C30: tecnologías de asistencia

Falta operar y registrar el flujo completo con una tecnología de asistencia real, indicando versiones, tareas y resultados y corrigiendo los problemas encontrados. Las comprobaciones automatizadas de teclado, etiquetas, foco o geometría sirven como evidencia complementaria.

## C31: dispositivos físicos

Falta registrar uso real en equipos físicos: apertura del HTML, edición, importación, exportación, cálculo, laboratorio, actualización y recuperación. Deben constar dispositivo, sistema, navegador, hash del archivo y fallos abiertos. [Protocolo manual existente](PRUEBAS_MANUALES_ACCESIBILIDAD_DISPOSITIVOS_R23.md).

## Alcance conservado

Permanecen 98 identidades heredadas sin confirmar, 48 cartas con 144 campos estadísticos históricos completados y tres registros con valores desconocidos. El motor mantiene seis familias, 56 IDs con 123 asociaciones de acciones y 32 ejemplos. La simulación de efectos de cualquier baraja requiere ampliar ese alcance además de completar el listado operativo.

La puntuación competitiva provisional y el importador satisfacen C32 por elección explícita del usuario. La calibración externa queda para una ampliación posterior. [Análisis global](ANALISIS_GLOBAL_REVISION28.md) · [Evidencias](../evidence/README.md).
