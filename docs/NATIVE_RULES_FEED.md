# Canal real de datos y efectos

El paquete inicial compatible está en la rama
[`actualizaciones/analizador-yugioh`](https://github.com/socramgns/MODERN/tree/actualizaciones/analizador-yugioh/native-rules),
commit `ebdd32ca55c5345c7e1106478b4b2843e38c7c6d`, secuencia **1000**.
El contador de secuencia identifica paquetes; no representa avance del proyecto.

La revisión real actual es **1001**, commit
`32701e96952ce3d71e222409c8b57b58001aab88`. Se generó desde fuentes nuevas y se
publicó mediante el publicador verificado. El mismo HTML pasó
[20 comprobaciones posteriores a la instalación](universal-validation/rules-live-1001-report.json),
con análisis y reproducción reales; no se sustituyeron respuestas del proveedor.

- El cliente resuelve el commit de la rama y descarga el manifiesto y los tres
  recursos desde ese commit inmutable.
- Verifica todos los bytes, datos, aliases, índice y fuentes Lua. No descarga
  JavaScript ni WASM nuevos.
- Prepara otro motor, ejecuta tres escenarios nativos y vuelve a reproducirlos.
  Sólo después guarda el paquete completo y cambia el motor activo.
- Puede restaurar el paquete guardado sin conexión externa y volver al anterior.
  Conserva el límite de secuencia alcanzado y protege las escrituras entre pestañas.

Se publicó únicamente `native-rules/`. El HTML estable y `app-version.json`
conservan los mismos objetos Git que tenían en el commit anterior del canal
(`9f7aca57f3cff92786a0377397134c7fff581f98`). El nuevo HTML de desarrollo sigue
entregándose en el espacio de trabajo, sin reemplazar el programa estable remoto.

El recurso `scripts.json.gz` contiene el texto fuente completo de CardScripts.
Los avisos AGPL originales se incluyen en el canal y manifiesto. Esta publicación
de componentes no cambia la licencia de la aplicación. La procedencia de BabelCDB
y la situación de licencia de su captura permanecen documentadas, sin inferir una
licencia distinta ni una certificación oficial.

Para comprobarlo desde el HTML: **⚙ → Actualización de datos y efectos → Buscar y
aplicar actualización**. La revisión automática utiliza el mismo proceso cada
seis horas mientras la página está abierta, la opción está activada, hay conexión
y no se está analizando una baraja.

La cadena de producción de nuevos paquetes ya está implementada y se utilizó
para publicar 1001. El workflow de seis horas está preparado, pero todavía no
está integrado ni acreditado en la rama predeterminada. No se presenta como
servicio programado activo. Véase
[automatización y alcance](AUTOMATIZACION_REGLAS_NATIVAS.md). Una actualización
del núcleo o SDK requiere un HTML nuevo.

Validación real: `docs/universal-validation/rules-live-report.json`. Comprueba
descarga HTTPS auténtica, ejecución del WASM, persistencia y restauración. No
sustituye respuestas del proveedor, no desactiva TLS y no acredita dispositivos
físicos ni apertura mediante `file://` en el navegador gestionado.
