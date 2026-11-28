# Actualizaciones y recuperación · R25.2

El entregable es `Analizador_YuGiOh.html`. El catálogo y el motor están incorporados; los datos nuevos se guardan en el almacenamiento del navegador. La comprobación automática funciona mientras el HTML está abierto, la opción está activada y hay conexión.

## Uso

1. Abre **Actualizaciones y recuperación** para consultar las versiones y fechas activas.
2. Pulsa **Buscar y aplicar datos** para comprobar las fuentes técnicas. La aplicación valida y guarda los candidatos antes de publicarlos.
3. Utiliza **Exportar copia de los datos actualizados** para conservar catálogo, listas y preferencias en un JSON con integridad. La exportación de barajas mantiene su función independiente.
4. Para importar esa copia, selecciona el JSON en **Restaurar copia de actualizaciones**. Se comprueba el contenido completo antes de guardar todos sus canales conjuntamente.
5. Los controles de reversión permiten recuperar el catálogo o una lista anterior validada.
6. Cuando haya una versión posterior del programa, **Descargar nuevo HTML verificado** comprueba sus bytes y ofrece otro archivo para guardar y abrir.

Los cambios de datos conservan los identificadores físicos y cantidades de la baraja. Los análisis dependen del contexto que utilizaron: cuando ese contexto cambia, deben volver a calcularse. Un fallo de consulta conserva los datos vigentes; el laboratorio conserva su partida cuando no se instaló ningún cambio.

Las restauraciones comparan las revisiones de todos los canales dentro de una transacción. Si otra pestaña guarda cambios durante una restauración fallida, la compensación obsoleta se rechaza y se intenta recargar el estado guardado actual. El diagnóstico informa de cualquier recuperación incompleta.

Las consultas fallidas de listas conservan el perfil vigente y los identificadores completados durante la espera. El fallback legado para datos borrados actúa únicamente cuando seguían faltando; respeta las instalaciones y reparaciones concurrentes.

## Evidencia de esta revisión

El [CI del código aceptado](https://github.com/socramgns/MODERN/actions/runs/46089451794) pasó **104/104 grupos**, la puerta estricta entre motores y los tres arranques obligatorios. La publicación y la descarga HTTPS del feed se verificaron por separado.

Las comprobaciones focales son independientes: **59 grupos de fuente**, **27 controles GUI** y **23 controles con temporizador real y fallos de fuentes provocados**. Esta última prueba conserva las 255 filas, los 237 identificadores del perfil TCG, su fecha y la partida con sus dos acciones reproducidas.

La prueba adicional con servidores reales, desde un origen HTTP local, pasó en 34,95 segundos: el catálogo pasó de **21.986 a 22.021 registros**, conservó todos los passcodes anteriores y restauró los snapshots desde IndexedDB al recargar. La API de GitHub quedó inaccesible mediante el túnel del entorno; funcionó la alternativa de fuentes raw comprobadas mediante doble lectura. Se mantuvieron TLS, proxy y CORS reales.

El Chromium administrado de este entorno bloqueó `file://` antes de consultar fuentes. Ese intento fallido se conserva como evidencia y no se reintentó. La apertura del archivo en Firefox pertenece a la prueba específica del CI. La comprobación adicional HTTP no certifica actualización desde todos los orígenes `file://` o equipos físicos.

Los [recibos e índices suplementarios](../evidence/revision25/local/supplemental-validation-index.json) distinguen cada alcance. Las rutas originales de los recibos se conservan; el índice asigna sus copias portables dentro del repositorio.

## Alcance

Los proveedores revisados son técnicos: cinco archivos BabelCDB y listas LFLists TCG, OCG y GOAT. Las fechas mensuales conservan su precisión; una consulta no certifica la vigencia oficial ni el pool completo de un formato. Los datos nuevos no implementan automáticamente efectos nuevos. La puntuación sigue estructural y provisional, conforme a la decisión del usuario.
