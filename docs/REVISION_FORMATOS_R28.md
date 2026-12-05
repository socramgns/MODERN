# Fechas y contexto de eventos · revisión 28.3

R28 corrige aprobaciones incompletas de construcción por formato. La declaración «sin lista general» se admite únicamente en el ámbito de eventos de Speed Duel. Para completar esa revisión hace falta un evento declarado con formato, identificador, versión, fecha efectiva, fuente HTTPS, jurisdicción y un booleano que indique si exige una lista de restricciones. Importar estos datos no autentica una publicación oficial.

## Uso en el mismo HTML

1. Selecciona Speed Duel y abre «Revisar fuentes, fechas y disponibilidad» en el editor de barajas por formato.
2. Descarga la plantilla de evento. Conserva el contexto actual y añade los campos del evento vacíos; no cambia las cartas.
3. Completa esos campos a partir de una fuente aplicable. La plantilla declara inicialmente que se necesita una lista. Cambia esa declaración únicamente si las reglas del evento lo sustentan.
4. Importa el contexto JSON y revisa el diagnóstico. La importación rechaza eventos incompletos, de otro formato, posteriores a la fecha seleccionada o con declaraciones de certificación. Conserva las cartas y el contexto anterior cuando rechaza el archivo.
5. Exporta el contexto o el diagnóstico de disponibilidad y restricciones para conservar la procedencia declarada. El diagnóstico incluye por separado las reglas del evento, la lista de restricciones y la pertenencia al pool.

Las sesiones anteriores con un evento identificado sólo por su nombre o ID siguen siendo recuperables. Sus cartas se conservan y la evaluación muestra los datos del evento pendientes. Las nuevas importaciones de contexto requieren sus metadatos completos. Una plantilla vacía sirve para preparar datos y se rechaza si se intenta utilizar como evidencia completa.

## Contratos corregidos

| Entrada | Resultado |
| --- | --- |
| `noGeneralList: "false"`, números, objetos o listas | Declaración inválida; no exime fecha ni versión. |
| `noGeneralList: true` en TCG, OCG u otro formato sin política de evento | Lista inválida; no produce una aprobación completa. |
| Evento Speed Duel con sólo ID y `requiresBanlist: false` | Contexto incompleto; no sustituye la fuente fechada del evento. |
| Día imposible acompañado de un mes válido | Rechazo; no degrada silenciosamente a precisión mensual. |
| Dos alias de fecha válidos pero diferentes | Rechazo por contradicción. |
| Fuente mensual con día explícitamente desconocido | Conserva el mes y `effectiveDate: null`; no inventa un día. |
| Loader explícito con una fecha nueva | Reemplaza el grupo anterior de fechas antes de validar. Las contradicciones del propio payload siguen rechazándose. |

La compatibilidad admite exclusivamente el par histórico `NO_GENERAL_FNL` / `EVENT_SPECIFIC_ONLY` del perfil Speed Duel como marcadores de ámbito, sin interpretarlos como fechas. Los proveedores automáticos y los loaders que sólo devuelven filas conservan sus contratos anteriores. Los rechazos preservan la lista instalada y las copias de recuperación.

Las filas de restricciones y sus presupuestos compartidos siguen aplicándose aunque los metadatos del evento estén incompletos. La ausencia de metadatos no elimina restricciones conocidas. El diagnóstico también señala que falta una lista si el evento la exige.

## Validación y límites

Las suites nuevas revisan la normalización de restricciones, los eventos declarados y el flujo real del HTML con almacenamiento y descargas nativos. Las pruebas utilizan datos sintéticos identificados como tales y no acreditan eventos, pools, tecnologías de asistencia o equipos físicos. Se conservan los 113 comandos obligatorios de R27 y se añaden cuatro: 117 comandos y dos invariantes, para 119 grupos en el runner completo.

R28 avanza en C29 sin cerrarlo: siguen faltando fuentes y reglas completas aplicables a todos los formatos anunciados. C30 y C31 requieren evaluación con tecnologías de asistencia y dispositivos físicos. La estimación global permanece en aproximadamente 85%, con rango orientativo 80–90%; los 29/32 criterios de R27 no miden esfuerzo ni cobertura universal.

La puntuación competitiva permanece estructural y provisional por decisión del usuario. No se amplía el catálogo ni la cobertura de efectos en esta revisión. La identidad de las declaraciones sin lista general incluye ahora el booleano verdadero. Las identidades ordinarias conservan sus bytes. Cambiar la declaración en cualquiera de los dos sentidos instala y publica el cambio. Las cachés y copias antiguas se compatibilizan únicamente después de verificar su hash completo y su identidad heredada exacta; la recuperación no consume historial ni reutiliza como nueva una comprobación de vigencia anterior.

La versión 28.3 permite que el actualizador distinga esta entrega de las vistas previas 28, 28.1 y 28.2. La verificación de compatibilidad conserva las comprobaciones originales, usa cargas HTTP locales reales y bloquea solicitudes externas. La carga del catálogo incorporado y la lectura del archivo seleccionado se completan antes de activar la desconexión nativa; la búsqueda y la revisión de la sesión se ejecutan después, sin conexión. Este arnés no acredita el arranque desconectado ni la lectura desconectada de archivos en WebKit.
