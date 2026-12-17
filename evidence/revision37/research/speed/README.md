# Speed: dossier separado y huecos verificables · R37

La nueva consulta del 16 de diciembre de 2026 conserva la [página comercial SBTK](sources/sbtk-product-network.html) y su [recibo](receipts/sbtk-product-network.json): HTTP 200, 32.403 bytes, SHA-256 `d56afe00fd1583002c6d575a37823bb2c164ab5cfdab0a6b5828557472b20722`. Se usaron HTTPS, CA normal y proxy heredado, sin cookies ni credenciales. El primer intento de ejecución restringida terminó en `URLError` sin respuesta HTTP; el intento con acceso de red autorizado respondió 200. El primer [recibo BLOQUEADO](receipts/sbtk-product.json) se conserva sin reemplazar. No hubo reintentos de un host que hubiera denegado acceso HTTP. `Last-Modified` es metadato de transporte; no se convierte en fecha de publicación ni en vigencia de reglas.

La página sitúa el lanzamiento del booster principal en `12/06/2019`, el de OTS en `12/05/2019` y la legalidad de ese producto en `12/06/2019`. Estos valores literales no sustituyen la fecha `2019-11-30` del producto Sneak Peak de Neuron. También declara cuatro nuevas Skills para elegir en el Sneak Peek y afirma que sólo se conseguían allí. No nombra esas cuatro Skills. El roster de cinco CIDs de cartas normales/efecto/mágica/trampa no permite declarar completo el material del evento.

Se conserva un [dossier candidato](proposed/sbtk-five-candidates.dossier.json) compatible con el importador existente. Incluye seis textos completos con SHA-256, siete fragmentos literales con líneas, cinco candidatos técnicos de R32 y los códigos de impresión observados en R34:

| CID | Nombre | Candidato técnico | Impresión observada |
| --- | --- | ---: | --- |
| 4038 | Two-Headed King Rex | 94119974 | SBTK-ENSP1 |
| 5559 | Jack's Knight | 90876561 | SBTK-ENSP2 |
| 11964 | Sphere Kuriboh | 33245030 | SBTK-ENSP3 |
| 5009 | Riryoku | 34016756 | SBTK-ENSP4 |
| 4849 | Reinforcements | 17814387 | SBTK-ENSP5 |

Las cinco capturas de detalle son copias exactas históricas del 13 de diciembre de 2026, con sus recibos originales, bajo `retained/r34/`. No se consultaron de nuevo y la revisión de hoy no actualiza su actualidad. Los ledgers R32/R34 también se conservan como entradas históricas sin modificar. [review.json](review.json) vincula cada copia a su archivo y SHA-256 original.

Todos los registros del dossier son `CANDIDATE_ONLY`, con `selectedPasscode`, región y plataforma en `null`. No contiene testigos `CID_PASSCODE`. La correspondencia por nombre y categoría técnica no acredita un passcode impreso. El componente `EN` se conserva como parte del código, sin inferir jurisdicción. Tampoco se acredita una imagen de la impresión SBTK con símbolo Speed, disponibilidad por evento/región ni reglas actuales. Estos requisitos permanecen **BLOQUEADOS por falta de evidencia**, no aprobados.

El [resultado de validación](dossier-validation.json) aplica `preview` del módulo real a este único asset en un contexto aislado, con formato Speed fijo y almacenamiento que rechaza escrituras. Verifica los seis textos/hashes, siete citas y cinco entradas. Dio `PREVIEW_VALIDO_SIN_INSTALAR`: cero passcodes elegidos, cero escrituras y ningún dossier instalado. No es una prueba de persistencia del navegador ni una certificación de las fuentes. Puede repetirse sin red con:

```sh
node evidence/revision37/research/speed/validate_dossier.cjs
```

`build_review.py` documenta cómo se construyó la propuesta. No modifica el catálogo ni el HTML. La validación del esquema no evalúa la suficiencia de los fragmentos para resolver identidades. Importar el dossier mediante el flujo existente conserva sus candidatos; no instala un pool ni migra identidades. El cierre de C29 requiere además evidencia oficial de CID/passcode/impresión, jurisdicción y contexto de evento, inventario y reglas de Skills, junto con la cobertura de otros productos y formatos.
