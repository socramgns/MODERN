# Evidencia de identidades heredadas · R26

R26 añade un expediente de consulta para **40 relaciones técnicas explícitas entre los 98 IDs heredados**. Se obtienen de pares numéricos exactos en mapas fijados de ProjectIgnis, no de una nueva comparación de nombres. El módulo verifica los bytes originales con SHA-256 y recalcula las relaciones antes de presentarlas.

La evidencia respalda técnicamente **20 de las 32 propuestas existentes** y alcanza **21 de las 51 incidencias de estadísticas desconocidas**. No recupera ningún valor estadístico, no cambia passcodes ni genera decisiones de migración. Las 32 propuestas y las 51 incidencias se conservan. **C27 y C28 siguen pendientes.**

## Consultar el expediente en el HTML

En **«Calidad de los datos»**, abre **«Evidencia de renombres técnicos de IDs» → «Consultar relaciones y procedencia»**. La tabla conserva el ID original y muestra el destino indicado por la fuente, su commit, huella y fila del mapa. Se muestran veinte registros por página y se puede buscar por nombre o passcode.

La vista inicial muestra las cuarenta identidades con relación. Activa **«Incluir IDs sin relación técnica»** para consultar las 98 identidades revisadas. **«Exportar evidencia de IDs JSON»** descarga el informe con su vínculo al catálogo y las limitaciones de la evidencia.

Estas acciones son de consulta. No seleccionan candidatos en la herramienta de copia revisada, no cambian barajas, estadísticas ni perfiles de efectos y no conceden legalidad o disponibilidad oficial. La puntuación competitiva sigue provisional por decisión del usuario.

Si cambia la compilación, la huella del catálogo o su inventario activo, el expediente queda obsoleto para ese contexto. La interfaz deja de presentar relaciones utilizables y muestra que requieren una revisión para los datos actuales. El informe conserva su vínculo histórico; no lo reasigna silenciosamente al catálogo nuevo.

## Fuentes fijadas y resultado

| Fuente técnica secundaria | Commit inmutable | Bytes verificados | Filas del mapa | IDs heredados con relación |
| --- | --- | ---: | ---: | ---: |
| [DeltaBagooska](../src/data/review/revision26/DeltaBagooska-mappings.json) | `e51a1d4d57a7bc146d47fbe5581351efdcbf1ee2` | 33.560 | 1.467 | 0 |
| [DeltaPuppetOfStrings](../src/data/review/revision26/DeltaPuppetOfStrings-mappings.json) | `56a6e9db41c10b95a9ec2e09b9cee848cc015fa2` | 44.352 | 1.938 | 40 |

SHA-256 de los bytes originales:

- DeltaBagooska: `e3d9e0ec542caf21fc28c693e4d242abd93c8fdcaa39acd957f850dd47499687`.
- DeltaPuppetOfStrings: `62eeadef70348b2aab5b8dc5beecb542d11a2cc423d43988c9be88e9728ac37f`.

El [recibo de transporte](../src/data/review/revision26/network-receipts.json) registra las URLs HTTPS inmutables, las respuestas y sus tamaños. Las consultas a la API de GitHub terminaron en CONNECT 403; la obtención de revisiones mediante Git y las descargas de archivos por commit sí funcionaron. No se confundieron esos resultados ni se desactivaron TLS o el proxy.

El [informe de revisión](../src/data/review/revision26/technical-script-rename-review.json) conserva los 98 registros y los índices exactos de las relaciones. Sus bytes tienen SHA-256 `174bc534ebf5b8c2a94a45ce26768bf28cae4227414990cca9976f42732121fc`. Está vinculado a la huella de catálogo `cc265022039bba09fc31e8e3a48afb0030e5a81cab0c30c386843fcd75e1cba6` y al commit de partida `f48fbd57820bf1fac676180ef2ae41291de9175e`.

El [paquete incorporado al HTML](../src/data/review/revision26/legacy-mapping-evidence.json) contiene ese recibo y los textos originales exactos de ambos mapas. El [índice de evidencia](../src/data/review/revision26/evidence-index.json) permite comprobar tamaños y hashes de todos los archivos conservados. El módulo también fija las revisiones y huellas esperadas: no basta con sustituir en el paquete un archivo y su hash declarado.

Los 58 IDs restantes no aparecen como originales de relaciones en esos dos mapas fijados. Es un resultado negativo limitado a esas fuentes, no prueba de que no exista ninguna relación histórica en otros archivos o revisiones. Bagooska contiene una fila duplicada idéntica ajena a los 98 IDs; no representa un destino conflictivo ni aumenta las cuarenta relaciones.

## Qué acredita el mecanismo conservado

Se conservan [el generador de mapas](../src/data/review/revision26/generate_mappings.py), [el workflow](../src/data/review/revision26/commit-delta-puppet-repo.yml) y [su recibo](../src/data/review/revision26/mapping-mechanism-receipt.json), obtenidos del archivo CardScripts fijado en `915c6ff63518a04e18d16ee45962d75a8c8be264`.

El generador convierte rutas renombradas `c<old>.lua` y `c<new>.lua` en pares numéricos. El workflow lo invoca sobre renombres detectados por Git. **Aunque el archivo conservado se llama `commit-delta-puppet-repo.yml`, su contenido apunta a DeltaBagooska.** Documenta el mecanismo compartido de generación; no acredita por sí solo el historial individual de cada relación incluida en DeltaPuppetOfStrings.

El archivo Lua es una implementación técnica secundaria. Su renombre indica una relación explícita entre dos IDs dentro de ese sistema; no certifica equivalencia oficial de cartas de Konami. La coincidencia de tipos amplios de carta y la presencia de todos los destinos en el catálogo son comprobaciones adicionales del diagnóstico, no una autorización para transferir estadísticas o efectos.

## Comprobaciones y pendientes

Durante la preparación del módulo se observaron **16/16 grupos unitarios satisfactorios**, utilizando los mapas y el catálogo reales. Cubren huellas de ambas fuentes, pares e índices, alteraciones de contenido y procedencia, certificaciones falsas, WebCrypto no disponible, propiedades ejecutables y cambio de contexto. Comprueban que las cartas, la baraja, las estadísticas desconocidas y las propuestas existentes se conservan. El comando reproducible es:

```bash
node tests/legacy_mapping_evidence.cjs
```

Una auditoría local independiente registró **414 comprobaciones satisfactorias** de recibos, bytes, relaciones, destinos, tipos amplios y ausencia de conflictos o ciclos desde los IDs heredados. Sus registros de sesión están en `/workspace/r26-validation/identity-display/independent-receipt-audit.json`; la ejecución unitaria está en `unit-results.json` del mismo directorio. Son resultados de fuente y de evidencia local: no constituyen una aceptación del HTML final, pruebas de tecnologías de asistencia o uso en dispositivos físicos. La GUI y el CI completo están registrados por separado en [Estado de R26](ESTADO_PROYECTO.md) y en el [índice de evidencia](../evidence/revision26/index.json).

La implementación de consulta está en [legacy-mapping-evidence.js](../src/app/legacy-mapping-evidence.js) y sus pruebas en [legacy_mapping_evidence.cjs](../tests/legacy_mapping_evidence.cjs). Cualquier futura corrección de estadísticas requiere evidencia de los bytes originales del **mismo passcode y tipo**, seguida de revisión. Una migración necesita su propia decisión explícita y evaluación de efectos y procedencia. Este expediente no realiza esas operaciones ni cierra C27 o C28.
