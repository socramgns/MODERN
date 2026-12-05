# Identidad y publicación de «sin lista general» · implementado en R28.1

El defecto reproducido en R28 está corregido desde R28.1 y se ha vuelto a comprobar sobre el HTML candidato R28.3. El plan inicial y su reproducción permanecen, sin reescribir, en `history/initial-source-9e8aee3/`; el expediente R28.1 se conserva en `history/pre-r282-matrix-c93ef002/` y el de R28.2 en `history/pre-r283-matrix-dc8357ba/`. Este informe local no declara aceptada la entrega: la validación remota completa y la comprobación de la publicación siguen siendo pasos independientes.

## Comportamiento corregido

`snapshotIdentity` conserva la serialización anterior, byte por byte, para las declaraciones ordinarias con `noGeneralList:false` o ausente. Añade `noGeneralList:true` únicamente para Speed Duel válido que lo declare. Por ello, cambiar la bandera en cualquier dirección produce una identidad y una instalación distintas, incluso cuando coincide el `contentSha256`. `publish()` copia la misma bandera al perfil vivo `BANLIST_PROFILES`.

La validación con `requireIdentity:true` continúa estricta por defecto. La compatibilidad con la identidad antigua está limitada a una declaración Speed válida, con bandera original estrictamente `true` e identidad anterior exacta. Solo la habilitan las rutas de recuperación que acaban de verificar el payload completo: slots durables cargados por el almacén y backups cuyo cuerpo completo pasó la comprobación SHA-256. Las instalaciones nuevas deshabilitan expresamente esa excepción.

Recuperar una identidad antigua publica la identidad nueva en memoria sin reescribir automáticamente los slots ni consumir historial. La reversión conserva el control de revisiones CAS. La frescura heredada se invalida antes de las notificaciones síncronas, con `checkedAt:null`; los recibos describen el cambio de identidad. Una declaración sin día efectivo conserva esa ausencia, sin fabricar una fecha.

La migración conserva la bandera cubierta por la integridad del payload; no reconstruye una intención perdida ni autentica su procedencia. El SHA-256 detecta cambios de bytes, pero no convierte una lista declarada en una fuente oficial.

## Evidencia comprobada

- **18/18 grupos de fuente**: transiciones durables, historial, publicación, rechazo estricto, compatibilidad exacta, restauración y rollback, backups, corrupción, conflictos CAS y fallo de almacenamiento. La contraprueba anterior falla en 10 de los 18 grupos.
- **960 comparaciones independientes** mantienen idéntica la serialización ordinaria anterior, variando formatos, fechas, modos y filas. La revisión comprueba también la optimización por contenido y los recibos independientes.
- **Tres comprobaciones nativas nuevas**, dentro de un flujo de formato **18/18**, ejecutan `false→true→false` con IndexedDB real, rollback y reapertura sin perder las 20 cartas. La prueba utiliza eventos y declaraciones sintéticas, sin afirmar vigencia oficial ni aceptación en equipos físicos.

Artefacto nativo probado: revisión `2026.12-stable.28.3`, build `68a54b8e81ff9e951183159f37bcfb817f4c186896e68f528901fff2bc2f3879`, HTML SHA-256 `31930d873ac0860040149b897840a080a93d23b93446393b7de60a1b05bd3dbe`, 9.328.672 bytes. El commit fuente es `ac5f1700848d7ee9d5a6f077d85737bdf54c8b45`; el JSON y el recibo de revalidación adjuntos comprueban sus bytes comprometidos.

Los hashes de las fuentes coinciden con los recibos:

| Archivo | SHA-256 |
| --- | --- |
| `src/app/formats.js` | `17ba7caa4455d636a87230ff73f65daeacb1940638fceebc45be4da8a1556fc8` |
| `src/app/updates.js` | `4b81a0f8eaefd52ee005fe2c6d98024093a6dc53af6f8181d142c2dabd7ac4fe` |
| `tests/snapshot_identity_r28.cjs` | `d074b4ae1d00f88cdd69b16e21f24079d27495cb9f7cf252285a8ef910e354ef` |

Recibos actuales: `../r283-local/snapshot-identity-r28-results.json`, `../r283-local/independent-identity-results.json`, `../r283-local/node-summary.json`, `../r283-local/format-context-results.json` y `matrix-revalidation-receipt.json`. Las suites y el flujo nativo se ejecutaron de nuevo sobre las fuentes y el HTML R28.3. El recibo original de implementación en `../identity-fix/implementation-receipt.json` conserva sus hashes anteriores: las correcciones posteriores de URLs y de cancelación cambiaron los bytes de los módulos, sin cambiar esta serialización de identidad. Las guardas de cancelación y los resultados posteriores a una escritura iniciada tienen sus regresiones separadas. No se retitularon los ensayos anteriores como ejecuciones nuevas.

## Pendientes que permanecen

La identidad de un snapshot es distinta de la identidad de una carta. Esta reparación no resuelve las 98 identidades heredadas sin confirmar ni añade migraciones de passcodes. Tampoco añade perfiles de efectos o proveedores automáticos.

Continúan C29 —fuentes, disponibilidad y reglas completas de los formatos anunciados—, C30 —flujo real con tecnologías de asistencia— y C31 —equipos físicos—. El importador competitivo sigue disponible y su puntuación permanece provisional por decisión del usuario. Los 29/32 criterios aceptados y la estimación global aproximada del 85 %, con rango 80–90 %, se mantienen; este arreglo no justifica un nuevo porcentaje global exacto.
