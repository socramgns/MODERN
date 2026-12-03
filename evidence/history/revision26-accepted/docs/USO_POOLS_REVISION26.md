# Pools de cartas por formato · R26

Un pool es el inventario de passcodes que una fuente declara disponibles para un formato, una versión y una fecha. R26 permite comprobar su contenido, guardarlo en el navegador, seleccionarlo para el análisis y recuperar el pool anterior. La importación conserva las cartas y sus cantidades en Main, Extra, Side y Skills.

La pertenencia al pool y las restricciones de copias se evalúan por separado. Estar fuera del pool declarado no equivale a figurar como prohibida en una lista. Importar una fuente no acredita que sea oficial, completa o vigente: la declaración `complete: true` corresponde a quien prepara el archivo.

## Importar y utilizar un pool

1. Abre el HTML y selecciona el formato de la baraja. En el editor abre **«Importar y recuperar pools de cartas por formato»**. Para formatos históricos, prepara primero la fecha del contexto que quieras analizar.
2. Si necesitas preparar el archivo, pulsa **«Descargar plantilla de pool JSON»**. Añade una versión, una fecha efectiva y una URL HTTPS reales, además de los passcodes exactos. Declara el inventario completo únicamente cuando lo hayas comprobado.
3. Elige el archivo en **«Importar pool JSON (hasta 4 MiB)»**. Revisa la vista previa: formato, versión, fecha, fuente declarada, número de IDs y las dos huellas. Si modificas el formato o su contexto, vuelve a importar y revisar el archivo.
4. Pulsa **«Instalar pool revisado»**. Se guarda el pool del formato; la selección del contexto actual permanece como estaba.
5. Pulsa **«Usar pool guardado»** cuando quieras incorporarlo al contexto del análisis. Se vuelve a comprobar la fecha: un pool posterior a la fecha histórica seleccionada, o todavía no efectivo para la fecha del contexto, se rechaza. Esta acción cambia el contexto; las cartas, zonas y cantidades se conservan. Repite los análisis que dependan del contexto anterior.
6. Pulsa **«Exportar pool guardado JSON»** para descargar su copia. El archivo se puede volver a importar mediante el mismo flujo de revisión e instalación.

La aplicación usa IDs numéricos exactos. Rechaza duplicados, cantidades fraccionarias usadas como IDs, IDs escritos como cadenas, fechas imposibles, otro formato, declaraciones incompletas o huellas que no coincidan con el contenido. También rechaza certificaciones verdaderas que el archivo importado no puede otorgar.

## Recuperación y copias

Al volver a abrir el HTML, el servicio recupera los pools íntegros guardados por ese navegador y origen. Comprueba de nuevo sus huellas y estructura. Esta recuperación no selecciona automáticamente un pool distinto en el contexto de la baraja. La sesión puede conservar su propia selección anterior; conviene revisar el resumen del formato.

**«Recuperar pool anterior»** restaura la última ranura anterior íntegra del formato. Tampoco cambia la selección activa del contexto: pulsa después **«Usar pool guardado»** si deseas utilizar el pool recuperado. La función requiere una copia anterior válida; no constituye un historial ilimitado.

La copia general de **«Actualizaciones y recuperación»** contiene catálogo, listas y configuración. **Los pools tienen su propia exportación JSON y no están incluidos en esa copia general.** Exporta por separado el pool que necesites conservar de cada formato. Cada exportación contiene el pool guardado actual; no incluye sus ranuras anteriores ni todas las barajas de la biblioteca.

El almacenamiento usa IndexedDB. Si el navegador impide guardarlo o no permite calcular SHA-256, la aplicación informa del fallo y no presenta una instalación temporal como persistente. Los datos pertenecen al navegador y al origen de apertura: otro navegador, perfil, dirección o contexto de archivo puede tener un almacén diferente. Conserva una exportación antes de borrar los datos del navegador.

Si otra pestaña modifica el mismo pool después de la vista previa, la instalación se rechaza. Vuelve a importar y revisar el archivo con el estado actual. No cierres otras pestañas ni borres sus cambios para forzar la instalación. Los fallos de validación o de escritura previos a guardar conservan el pool anterior; un fallo posterior a una escritura confirmada se distingue en el diagnóstico y requiere revisar el estado recuperado.

## Formatos y límites del alcance

| Formato del editor | Clave JSON del pool |
| --- | --- |
| TCG Advanced | `tcg` |
| TCG Traditional | `tcgTraditional` |
| OCG | `ocg` |
| Master Duel | `master` |
| Duel Links Speed | `duelLinksSpeed` |
| Duel Links Rush | `duelLinksRush` |
| Rush físico | `rush` |
| Speed Duel físico | `speedDuel` |
| GOAT | `goat` |
| Time Wizard | `timeWizard` |

Cada formato conserva su pool independiente. Un pool importado para Master Duel no sirve como inventario de Duel Links. En GOAT y Time Wizard también debe corresponder a la fecha histórica seleccionada.

Esta función no descarga ni autentica inventarios digitales, impresiones Speed Duel, reglas de Skill, desbloqueos de Extra, metadatos Legend o reglas históricas de evento. Esos datos y fuentes siguen pendientes en C29. Los diez formatos de construcción no amplían el motor causal fuera de su alcance TCG registrado. La puntuación competitiva permanece provisional por decisión del usuario.

## Apéndice: archivo y huellas

La plantilla descargada tiene esta forma. Sus campos vacíos y `complete: false` señalan que todavía falta completar la evidencia; no es un pool de ejemplo para cartas reales:

```json
{
  "format": "tcg",
  "version": "",
  "effectiveDate": "",
  "source": "",
  "complete": false,
  "ids": []
}
```

Usa fechas efectivas `AAAA-MM-DD`, una URL HTTPS de procedencia y un array de enteros positivos. El formato debe corresponder al seleccionado en el editor. La URL se conserva como declaración; importar el archivo no la consulta para autenticarlo. La entrada admite hasta 100.000 IDs y 4 MiB de texto JSON UTF-8, además del control de tamaño del archivo en la interfaz.

La exportación usa el esquema `ygo-format-pool/v1`. Contiene `snapshot`, su `contentSha256` y las declaraciones de certificación en falso. El snapshot incluye la autoridad `USER_DECLARED_DATED_POOL`. No añadas campos desconocidos ni cambies una huella conservando contenido diferente.

Las dos huellas tienen fines distintos:

- **`contentSha256`** cubre el contenido normalizado: formato canónico, versión, fecha efectiva, fuente, `complete: true` e IDs exactos ordenados numéricamente. Cambiar solo el orden de los IDs no cambia esta identidad; repetir un ID se rechaza.
- **`rawByteSha256`** cubre el texto JSON efectivamente leído en esa importación y vuelto a codificar como UTF-8 mediante `TextEncoder`. Cambiar espacios o el orden de campos puede cambiar esta huella sin cambiar la del contenido. No se presenta como huella de bytes originales que el lector de texto no haya preservado. Una huella de texto importada desde otro archivo se sustituye por la calculada en la importación actual; si se usa la API con un objeto en lugar de texto, queda `null`.

Para reproducir la huella de contenido, el objeto canónico se serializa mediante `JSON.stringify` con este orden de claves: `format`, `version`, `effectiveDate`, `source`, `complete`, `ids`. Sus bytes UTF-8 se procesan con SHA-256. Las fechas se normalizan y la versión se recorta según el normalizador de formatos. Las huellas comprueban igualdad de contenido, no firma digital, autoría, carácter oficial ni vigencia del publicador.

La implementación está en [format-pools.js](../src/app/format-pools.js), [formats.js](../src/app/formats.js) y [format-editor.js](../src/app/format-editor.js). [format_pools.cjs](../tests/format_pools.cjs) y [format_pools_browser.py](../tests/format_pools_browser.py) definen las comprobaciones de fuente y de interfaz. Este documento describe el flujo implementado; la aceptación del HTML final depende de los resultados de entrega registrados por separado.
