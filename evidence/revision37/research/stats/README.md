# Tres CIDs oficiales y tres estadísticas legacy pendientes

Los nuevos detalles públicos oficiales conservan datos exactos para CIDs de Neuron. La [transcripción](official-cid-witness.json) incluye citas HTML, líneas, hashes y seis filas de impresión; la [propuesta separada](proposed-cid-asset.json) está indexada por CID, lleva `selectedPasscode:null` y **no es importable al catálogo**.

| CID oficial | Nombre | Atributo / tipo mostrado | Nivel | ATK / DEF | Impresión de interés |
| --- | --- | --- | ---: | --- | --- |
| 15883 | Fossil Machine Skull Buggy | EARTH / Rock / Fusion / Effect | 4 | 1400 / 1200 | SGX4-END22, PID 2000001338000, 2024-03-29 |
| 18155 | Shell of Chaos | DARK / Machine / Effect | 4 | 1600 / 0 | PHHY-EN010, PID 2000001228000, 2023-02-10 |
| 18156 | Core of Chaos | LIGHT / Thunder / Tuner / Effect | 2 | 0 / 1600 | PHHY-EN011, PID 2000001228000, 2023-02-10 |

La fila `SGX4-END22` vincula documentalmente a Skull Buggy con una impresión Speed Duel GX: Midterm Destruction. No equivale a identificar el passcode técnico `10040267` ni el registro legacy `100000620`. El detalle conserva además `GFP2-EN021`; Shell/Core conservan respectivamente `MP24-EN308`/`MP24-EN309`. Las fechas son las observadas para esas ediciones en la vista inglesa; no prueban primera disponibilidad, región ni vigencia de un evento.

Se guardaron nueve respuestas HTTP 200: los rosters PHHY y BLAR, la búsqueda de Skull Buggy, tres detalles y tres PNG oficiales enlazados desde los detalles. El roster BLAR **no contiene Skull Buggy** y se conserva como resultado negativo de esa consulta. El roster PHHY permite localizar Shell/Core; los detalles aportan las estadísticas. Son pasos dependientes de investigación, no nueve fuentes independientes para una misma afirmación. Un primer intento PHHY fue **BLOQUEADO** antes de HTTP por el entorno restringido (`Operation not permitted`); su recibo sin cuerpo se conserva. Una consulta posterior con acceso de red autorizado obtuvo 200, sin cambiar CA, proxy, TLS ni cookies. No se consultó un host denegado por HTTP ni se usaron excepciones TLS.

Los tres PNG se identificaron por sus bytes PNG y se inspeccionaron visualmente. Muestran `SAMPLE`, nombre, nivel, atributo/tipo y ATK/DEF, pero omiten passcode, código de edición y texto de efectos. No se atribuyen a una impresión concreta ni demuestran su símbolo Speed.

[baseline-comparison.json](baseline-comparison.json) conserva las tres incidencias y propuestas R27, sus fuentes fijadas y las tres filas originales del catálogo. Estas estadísticas desconocidas pertenecen a tres de las 98 identidades pendientes; no son tres identidades adicionales.

- `100000620`: los históricos incluyen 2000/800 y 1400/1200, y el texto legacy de Skull Buggy difiere del detalle oficial. Su candidato `10040267` procede de nombre/tipo sin par técnico exacto de renombre en R27.
- `101111010`: candidato `77312273`, con par técnico secundario de renombre; el tipo legacy `33` difiere de `33554465` por `SPECIAL_SUMMON_ONLY`.
- `101111011`: candidato `3806388` (representación a ocho dígitos `03806388`), con par técnico secundario; el tipo legacy `4129` difiere de `33558561` por el mismo bit.

La condición oficial «Cannot be Normal Summoned/Set. Must be Special Summoned by card effect» apoya documentar la diferencia de Shell/Core. No convierte un par técnico secundario en una equivalencia oficial de IDs. Los tres puentes CID–passcode y la equivalencia legacy permanecen **BLOQUEADOS por falta de evidencia suficiente**. No se rellenaron estadísticas, no se modificó el catálogo, no se eligieron migraciones y C29 sigue abierto.

Antes de usar la propuesta en el catálogo se necesita evidencia suficiente CID–passcode, una decisión explícita de identidad que resuelva los conflictos históricos/tipos y una migración versionada que preserve procedencia, notas y barajas, con validación del runtime y del artefacto único. Esta investigación no aplica esa migración.
