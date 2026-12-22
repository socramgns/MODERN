# Paquetes de datos y efectos del analizador

Este canal contiene los datos y el texto fuente Lua de CardScripts para el motor nativo del HTML de desarrollo. El cliente obtiene un commit fijo, comprueba todos los recursos y ejecuta pruebas de reglas antes de guardar y activar el paquete completo.

El paquete admite el mismo core y SDK indicados por su manifiesto. Actualizar JavaScript o WASM requiere un HTML nuevo; estos archivos no sustituyen el programa estable del directorio superior. La secuencia publicada es monotónica.

`scripts.json.gz` contiene los archivos Lua completos en `scriptsMap`, con rutas originales y aliases explícitos. `script-sources.json.gz` identifica cada archivo y sus hashes. Los avisos originales están en `COPYING`, `CardScripts-README.md` y `manifest.json`. CardScripts se conserva bajo AGPL-3.0-or-later; esta publicación de componentes no modifica la licencia de la aplicación.

Los datos proceden de BabelCDB y mantienen su procedencia en el recurso y manifiesto; la captura de ese repositorio no establece una licencia explícita de la base. Los registros técnicos y estos tests no certifican un pool oficial, legalidad fechada, todos los efectos ni puntuación competitiva.

La revisión automática del cliente necesita la página abierta y conexión. Publicar este paquete no automatiza por sí solo la preparación y validación de nuevas revisiones upstream.
