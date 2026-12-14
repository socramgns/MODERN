# R34: helpers preparados, sin ejecutar

Los scripts apuntan a `/workspace/MODERN-r34` y guardan resultados en `/workspace/r34-validation`. No se ha ejecutado ninguno durante la preparación ni se han copiado informes R33 como aceptación R34. El HTML principal sigue siendo R33 hasta superar todos los gates del candidato nuevo.

`source.template.json` es una plantilla sin candidato ni ejecución vinculados. Crear `source.json` únicamente después de congelar un commit real, con:

- `revision: 2026.12-stable.34`, `sourceBranch: entrega/analizador-yugioh-estable34`.
- `sourceCommit`, `buildId`, `htmlSha256`, `bytes`, `runId`, `runUrl`: valores reales del mismo candidato y ejecución principal.
- `bindingState: BOUND_IMMUTABLE_CANDIDATE_AND_MAIN_RUN`; `expectedGroups` y `requiredGroups`: 136.
- `exampleCount: 35`, `registryIdentityCount: 57`; `cardActionAssociations` y `priorityAdapterCount` se rellenan con los recuentos reales, todavía pendientes al preparar los scripts.
- `focusedSuites.blackout` y `focusedSuites.dossiers`: rutas relativas `local/…`, `nodeSchema`, `browserSchema`, `nodeCases`, `replayWitnesses` y `browserChecks`, tomados de informes aprobados reales. Las rutas de dossiers de la plantilla son propuestas y deben coincidir con los archivos realmente generados.
- `researchVerificationPath` y `researchVerificationSha256`, opcionales: verificación offline nueva bajo `evidence/revision34/research/`, sin retitular su captura histórica como una descarga nueva.

`diagnostic-source.json` vincula los mismos bytes, commit, rama y revisión a la ejecución separada de diagnóstico. No sustituye el CI principal.

## Contratos de las pruebas focales

Cada informe Node declara `pass`, `schema`, `total`, `tests` con resultados reales y `witnesses`. El alcance conserva `officialRulesCertified: false` y `competitiveCertified: false`. Blackout declara `effectId: ACTIVATE_SWORDSOUL_BLACKOUT`, `qaProbesExcludedFromWitnesses: true` y al menos una traza con `replayPass: true`. Dossiers tiene exactamente cero testigos de replay: importar datos no constituye una jugada causal.

El binding Node contiene `pass`, `reportSha256` del informe real, `cases`, `freshReplayWitnesses`, `runtimeFiles` y `testSources` con sólo los archivos realmente cargados, `htmlBuildBinding: null` y `runtimeHashesUnchangedAtRunBoundaries: true`. Los hashes antes/después no acreditan estabilidad continua durante toda la ejecución. El finalizador compara cada hash con el árbol actual y con los bytes comprometidos del candidato. Exige:

- Blackout: `src/app/combo-engine.js`, `src/app/swordsoul-blackout.js`, `src/data/cards.json`; prueba `tests/blackout_normal_r34.cjs`.
- Dossiers: `src/app/update-store.js`, `src/app/formats.js`, `src/app/format-dossiers.js`; prueba `tests/format_dossiers_r34.cjs`.

Cada informe de navegador identifica `buildId` y `htmlSha256`, controles reales, `pageErrors: []`, `sourceInjection: false`, `applicationApisReplaced: false`, `physicalDevicesTested: false`, `assistiveTechnologyTested: false` y `competitiveCertified: false`. Se prueba el HTML exacto por HTTP nativo; no se usa un bypass de `file://` administrativamente denegado.

## Preservación, archivo y reconstrucción

`runner-preservation.json` exige 130 comandos R33 conservados, 134 comandos actuales y 136 grupos totales. Conserva argumentos y orden de todos los anteriores, presupuestos individuales, aserciones y controles nativos. `expectedExampleListExtended` es `{previous: 34, current: 35, allPriorIdsRetained: true}`. El paso completo sigue 85 minutos y el job 100; los dos workflows se comparan byte por byte con el fuente aceptado R33.

Antes del commit fuente deben archivarse los siete documentos comunes R33 desde `6765c3411d0fad240c35b65083a07e95ea99de5f` en `evidence/history/revision33-accepted`, con manifiesto. El fuente aceptado de esos documentos es `dff8b25252b15af4f9ef18aa83c700e856353e88`. El finalizador vuelve a comprobar cada byte contra el commit de documentación.

Debe existir exactamente un `*source-proof*.json` bajo `evidence/revision34`, con `pass`, `sourceFiles`, `buildId` y `htmlSha256`. `verify-frozen.py` comprueba los archivos comprometidos, el fingerprint real, el runner y los workflows. Luego reconstruye desde un `git archive` nuevo y compara manifiesto y HTML exactos. No reutiliza una carpeta de reconstrucción existente.

## Gates y entrega

Los siete gates requeridos son CI principal, diagnóstico de tres motores con apertura nativa de archivo, proveedores reales y recarga, revisión del fuente, reconstrucción aislada, bytes publicados y descarga nativa R33→R34 con ocho controles. Todos deben declarar el mismo `sourceCommit`, `buildId` y `htmlSha256`.

Los observadores sólo consultan metadatos y anotaciones permitidos de GitHub; no descargan logs ni artefactos. No contactar `uploads.github.com`, `results-receiver.actions.githubusercontent.com` ni `productionresultssa32.blob.core.windows.net`. Los recibos dicen expresamente que el informe remoto completo no se descargó y su hash anunciado no se recalculó.

La descarga usa exclusivamente `/workspace/yugioh-respaldos/estable33/Analizador_YuGiOh.html`, 9.391.285 bytes, SHA-256 `e6424e57c80d5bbc707ccfd73d44ad444017b88451a39f4ea42a41bbbf52f553`, build `ee9bba8b4fed1bf0eb788f2250d0683b7be018645a1ffba8e33922e32704a1b5`. La prueba empieza con esos bytes R33 y descubre/descarga R34 mediante solicitudes HTTPS reales, sin instalarla en la copia que se está ejecutando.

`finish-accepted.py` se ejecuta una sola vez con HEAD fuente limpio. Espera los siete gates, ejecuta el finalizador, permite sólo documentos y evidencia, hace commit/push normal y fetch explícito de la rama exacta, verifica ese vínculo y entrega atómicamente `/workspace/Analizador_YuGiOh.html` y `/workspace/Analizador_YuGiOh_R34.html`, modo 0644. Después crea y restaura el respaldo nuevo `estable34` y escribe el recibo. No ejecutar antes el finalizador por separado si se usará el controlador. Tras un fallo parcial, inspeccionar etapa y recibos y reanudar desde ella; no repetir desde cero ni reemplazar respaldos existentes.

La plantilla manual conserva tres flujos; añade tareas Blackout y dossiers a los 25 registros CSV y 14 indicaciones anteriores: 27 tareas CSV y 16 indicaciones JSON, todas NOT_RUN. C29/C30/C31 siguen abiertos, 29/32 criterios. La puntuación sigue provisional. Los dossiers no autentican fuentes ni cierran disponibilidad por formato. Los scripts no atribuyen pruebas de lector o dispositivos físicos a la automatización.

## Respaldo y promoción

Antes del respaldo deben terminar todos los escritores. `backup-project.py` rechaza `estable34`, su staging y su recibo si ya existen. `prior-backup-guards.json` conserva 13 enlaces reales: recibo R29 y recibo/manifiesto/HTML R30–R33. No exige un manifiesto R29 inexistente en esa ruta. Se comprueban todos antes/después y se fijan además los hashes conocidos del recibo/manifiesto/HTML R33. La recuperación clona el bundle, ejecuta fsck y compara cada archivo versionado.

La copia de BASE omite HTML sueltos, cookies y estado de navegador; los paquetes públicos de investigación ya saneados se copian completos mediante sus manifiestos, incluidos sus HTML. Conservan las capturas R29 y el seguimiento de cinco CIDs R33 con sus fechas y dudas originales.

Después de entregar y respaldar, `promote-canonical.py` verifica recibos y árbol limpio, separa el worktree R34, cambia `/workspace/MODERN` desde R33 aceptado a la rama R34 y comprueba cuatro HTML, índices, permisos y hashes. Es un paso separado que no vuelve a compilar ni modifica respaldos. Actualiza el checkpoint para que `worktree` apunte a `/workspace/MODERN` y el worktree de entrega quede explícitamente separado.
