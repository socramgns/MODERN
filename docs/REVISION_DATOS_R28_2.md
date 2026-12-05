# Contraste TCG del 4 de diciembre de 2026

La revisión corrige una omisión en la tabla TCG incorporada: **Perfectron Hydradrive Dragon está limitada a una copia**. La publicación consultada mantiene la fecha efectiva **2026-10-19** y contiene **156 nombres prohibidos, 93 limitados y 7 semilimitados: 256 en total**.

La descarga HTTPS y la comparación se ejecutaron en el mismo proceso mediante `tools/verify_official.py compare-url`. El [resultado conservado](../src/data/review/revision28/official-tcg-comparison-2026-12-04.json) acredita coincidencia de nombres, límites y fecha con los bytes [capturados de Neuron](../src/data/official/tcg-2026-10-19.html), SHA-256 `cb8a1fb61d0088e701ed50634d7fc8bb44f64bffda2d34699e1b14178528d886`. No encontró otras diferencias de restricciones respecto de la tabla corregida.

El documento, recibo y contexto revisados en octubre se conservan sin alterar en [su archivo histórico](../src/data/official/history/tcg-2026-10-19-reviewed-2026-10-26/index.json), junto con el snapshot de nombres anterior. Su contraste histórico de 255 nombres no se presenta como contraste del contenido recuperado en diciembre.

## Identidad y alcance

La nueva fila se incorpora por nombre. El catálogo conserva dos registros técnicos con ese nombre, `13203964` y `511027001`; el segundo procede de `cards-unofficial.cdb`. La resolución existente exige un único candidato exacto para asignar un ID, por lo que ambos candidatos continúan declarados como ambiguos. Esta revisión no certifica un passcode oficial, no cambia el catálogo ni migra identidades heredadas.

Los contadores, el resumen de la lista y la autocomprobación de nombres pasan a 93 limitadas y 256 nombres restringidos. Las regresiones verifican la nueva fila y reproducen el rechazo de la tabla anterior contra el documento nuevo.

El build vuelve a comprobar bytes y equivalencia del documento almacenado. Esa lectura local no vuelve a autenticar su origen. Se mantienen `currentListProven:false`, `officialPoolVerified:false`, `officialRulingsVerified:false`, `officialPasscodesVerified:false` y `competitiveCertified:false`: la comparación fechada no demuestra por sí sola disponibilidad regional, vigencia universal o reglas de las cartas.

## Referencias por formato

El registro de fuentes corrige los enlaces públicos de Speed Duel y Time Wizard a las rutas recuperadas del sitio oficial:

- `https://www.yugioh-card.com/en/speedduel/`
- `https://www.yugioh-card.com/en/play/alternate_format_tournaments/time-wizard/`

La corrección del enlace no certifica un pool ni la aplicación de todas sus reglas. C29 sigue pendiente; C30 y C31 requieren sus evaluaciones reales. La puntuación competitiva sigue siendo provisional por decisión del usuario.
