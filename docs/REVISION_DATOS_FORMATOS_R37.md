# Datos y formatos: evidencia acotada · R37

R37 conserva una mejora documental concreta: estadísticas y ediciones de tres CIDs oficiales, una nueva relación CID–impresión Speed para Skull Buggy y un dossier separado de cinco candidatos SBTK compatible con el importador existente. **No se resolvió ningún passcode oficial nuevo ni ninguna identidad legacy; no se transfirieron estadísticas ni se instaló un pool.** C29 sigue abierto y la puntuación competitiva sigue provisional.

El [paquete de investigación](../evidence/revision37/research/README.md) conserva diez respuestas HTTP 200 nuevas —siete HTML y tres PNG— con bytes originales y recibos fechados. Incluye pasos de búsqueda dependientes y un resultado negativo BLAR; no se contabilizan como diez confirmaciones independientes. Dos primeros intentos sin HTTP quedaron BLOQUEADOS por la ejecución restringida y se conservan por separado; tras obtener acceso de red autorizado, las consultas HTTPS normales respondieron 200. No se modificaron CA, TLS o proxy ni se reintentó un host que hubiera denegado HTTP. Los documentos históricos R32/R34 se copiaron sin modificar ni renovar su fecha de captura.

## Estadísticas oficiales por CID, separadas de los IDs legacy

La [transcripción oficial](../evidence/revision37/research/stats/official-cid-witness.json) liga los valores a sus detalles Neuron, fragmentos exactos y SHA-256:

| Nombre | CID | Nivel | ATK / DEF | Impresión fechada observada |
| --- | --- | ---: | --- | --- |
| Fossil Machine Skull Buggy | 15883 | 4 | 1400 / 1200 | SGX4-END22, Speed Duel GX: Midterm Destruction, 2024-03-29 |
| Shell of Chaos | 18155 | 4 | 1600 / 0 | PHHY-EN010, Photon Hypernova, 2023-02-10 |
| Core of Chaos | 18156 | 2 | 0 / 1600 | PHHY-EN011, Photon Hypernova, 2023-02-10 |

Las seis filas de edición transcritas incluyen también GFP2-EN021 y MP24-EN308/309. Las fechas de edición de la vista inglesa no se convierten en jurisdicción, primera disponibilidad o lista legal actual. Los tres PNG oficiales son imágenes `SAMPLE` sin passcode ni código de edición; no demuestran qué impresión retratan.

La [propuesta de asset por CID](../evidence/revision37/research/stats/proposed-cid-asset.json) conserva estos valores **fuera del catálogo y sin selección de passcode**. No es un archivo importable al catálogo. Los IDs legacy `100000620`, `101111010` y `101111011` continúan con estadísticas desconocidas. Esas tres incidencias están dentro de las 98 identidades pendientes, no se añaden a ellas.

El [contraste R27](../evidence/revision37/research/stats/baseline-comparison.json) mantiene los conflictos: Skull Buggy tiene valores históricos 2000/800 frente a 1400/1200 y texto legacy distinto; Shell/Core tienen pares técnicos de renombre, pero sus tipos completos difieren en `SPECIAL_SUMMON_ONLY`. La condición de invocación observada oficialmente aporta contexto para esa diferencia, sin acreditar equivalencia de los IDs legacy. Ningún dato se transfiere por coincidencia de nombre.

## Cinco candidatos SBTK listos para revisar mediante el dossier

El [dossier propuesto](../evidence/revision37/research/speed/proposed/sbtk-five-candidates.dossier.json) conserva cinco correspondencias CID–código de impresión observadas en R34: `4038→SBTK-ENSP1`, `5559→SBTK-ENSP2`, `11964→SBTK-ENSP3`, `5009→SBTK-ENSP4` y `4849→SBTK-ENSP5`. Sus candidatos técnicos siguen siendo candidatos: todos los registros tienen `reviewState:CANDIDATE_ONLY`, `selectedPasscode:null`, región/plataforma desconocidas y ningún testigo `CID_PASSCODE`.

El archivo incorpora seis cuerpos completos con sus hashes y siete citas literales. La [validación de su esquema](../evidence/revision37/research/speed/dossier-validation.json), ejecutada mediante `preview` del módulo real y un almacenamiento de sólo lectura, verificó los seis textos y las cinco entradas: **cero selecciones, cero escrituras, ningún dossier instalado**. Esa comprobación no prueba persistencia en navegador, autenticidad del contenido ni suficiencia para elegir un passcode. El flujo de importación existente puede conservar el dossier como evidencia declarada; no lo promueve a pool legal.

La nueva [página comercial SBTK](../evidence/revision37/research/speed/sources/sbtk-product-network.html) distingue las fechas literales del booster —OTS `12/05/2019`, lanzamiento y legalidad `12/06/2019`— de `2019-11-30` en el roster Sneak Peak. Declara además cuatro nuevas Skills exclusivas del Sneak Peek sin nombrarlas. El roster de cinco cartas no prueba que se haya documentado todo el material de ese evento. La incorporación hoy de las capturas R34 del 13 de diciembre no les atribuye una comprobación actual.

## Trabajo que continúa bloqueado por datos faltantes

- **CID–passcode oficial:** no hay testigo suficiente para los cinco candidatos SBTK ni para los tres CIDs de estadísticas. Nombre, familia alias y renombre técnico secundario no acreditan ese puente.
- **Impresión y evento:** faltan testigos del símbolo Speed ligados a la impresión elegida, jurisdicción, fecha efectiva y reglas aplicables. El componente `EN` no resuelve región.
- **Skills y cobertura:** faltan identidades y reglas de las cuatro Skills anunciadas para Sneak Peek, además de la cobertura completa de los demás inventarios/contextos de C29.
- **Migración legacy:** exige resolver explícitamente equivalencia/conflictos de identidad y tipo, preservar fuentes/notas/barajas y validar una migración versionada del runtime y del HTML único. La propuesta por CID no realiza esa operación.
- **Otros formatos:** esta revisión no aporta listas actuales verificadas de Rush, Master Duel o Duel Links, ni resuelve sus Skills, desbloqueos, Legend o los contextos históricos pendientes. Las siete fuentes inaccesibles de R29 figuran con estado heredado `BLOQUEADO`, sin aprobación ni nueva consulta en este alcance; no se afirma haber comprobado su acceso actual.

El inventario SHA-256 acredita conservación de estos archivos; no acredita actualidad, legalidad ni cierre de criterios. No se alteraron `src`, manifiestos operativos, diseño ni el HTML. Tampoco se ejecutaron suites generales, build, Git o CI como parte de esta revisión de datos.
