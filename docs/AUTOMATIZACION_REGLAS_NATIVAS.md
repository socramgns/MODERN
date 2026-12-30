# Producción mantenible de datos y efectos

La descarga e instalación en el HTML y la producción del canal son procesos
distintos. El consumidor ya funciona; estas herramientas implementan la cadena
de producción sin cambiar el núcleo ni las posiciones visuales.

## Evidencia actual

El workflow está desplegado en `master`. La referencia inmutable conocida al
construir 37.8 es **1007**, commit `ca66a0dcfe4be651e391f358e6ceea264f0a0eab`, en
la [evidencia de construcción](universal-validation/native-feed-build-reference-378.json).
Ese canal conocido y los datos iniciales incorporados se identifican por
separado. La referencia congelada y el archivo de fuentes no se modificaron al
recibir después **1009**, commit `23c41b70710b0f9c58aa293cf0856eaffc3f1dd0`.

El HTML 37.8 instaló 1009 por HTTPS y pasó 21 comprobaciones con proveedor, TLS
y core reales, análisis, vídeos y restauración:
[informe](universal-validation/378/rules-live-report.json),
[publicación 1009](universal-validation/native-feed-378-publication.json).
El productor fijado, sus gates y el core/SDK no cambian con la reparación del
adaptador de declaraciones. Las pruebas separadas de Prohibition y Lullaby no
se añaden por ello al workflow desplegado o al gate del instalador.

La entrega 37.7 se construyó con [1006](universal-validation/native-feed-build-reference-377.json)
y recibió [1007](universal-validation/native-feed-1007-publication.json), con 21
comprobaciones HTTPS sobre aquel hash. Esa evidencia conserva su alcance propio.

La entrega 37.6 se construyó con la referencia 1005 y recibió 1006 sin reconstruir
sus bytes, con 21 comprobaciones reales de proveedor, TLS y core. Su
[evidencia 1006](universal-validation/native-feed-1006-publication.json) conserva
manifiesto, fuentes, objetos ajenos preservados y el hash de aquel HTML. BabelCDB
`16eb696437fafa64de5c35b9149ca74fa2f6a4ad` y CardScripts
`ca76cb2d7c7cffb886d6dea1548a34129e9cb8c4` pertenecen a esa revisión histórica.

La entrega histórica 37.5 instaló **1005** y completó 21 comprobaciones con
proveedor, TLS y core reales, análisis, vídeos y restauración. La
[evidencia de 1005](universal-validation/native-feed-1005-publication.json)
conserva su manifiesto, fuentes, objetos ajenos preservados y ejecuciones reales.
Sus bytes no se reconstruyeron para recibir ese paquete.

La publicación histórica **1003**, commit
`047fb8e0fd5da62bf447aecba235d9d8e76cd515`, con CardScripts
`f9c46a68b3ef03cf1c39bc5a6a8679e80ccacbf6` y la captura de BabelCDB de 1002,
conserva su [recibo posterior](universal-validation/native-feed-postbuild-publication.json).
Su entrega HTML anterior instaló 1003 y pasó 21 comprobaciones HTTPS con análisis
y reproducción nativos. Esa evidencia no se atribuye al nuevo HTML por compartir
módulos o fuentes.

La evidencia histórica de construcción conserva la revisión real **1002**,
commit `eb9974022b5cdee82ea92a86cf1c6c1251ce02b8`, con BabelCDB
`7511a6c94794fb69d437744ee98af42a852ce138` y CardScripts
`3dd70f62b68c186db693a0e98f73f786abfd95f9`. El
[recibo histórico](universal-validation/native-feed-current-publication.json)
registra manifiesto, fuentes, cuatro verificaciones del productor, tres casos
nativos y tres reproducciones nuevas, además de los objetos preservados del
programa estable. El paquete tiene 24.574 entradas utilizables y 23.085 Lua;
estos conteos no miden efectos comprobados.

El [informe HTTPS de 37.8](universal-validation/378/rules-live-report.json)
identifica la secuencia y el archivo comprobados mediante su propio hash. Incluye
el bloqueo de solicitudes automáticas cuando se desactiva la opción general,
la instalación manual, el análisis nativo, las reproducciones y la restauración.

Como evidencia histórica, se ejecutó la cadena con BabelCDB
`816ab2181db0648482e90901ed74c1a5e43c30d6` y CardScripts
`b6451e3ea8f8341b3518f622a77ed2799842b88c`. El publicador nuevo publicó la
secuencia **1001**, commit `32701e96952ce3d71e222409c8b57b58001aab88`, después
de validar el paquete y ejecutar tres regresiones nativas y tres reproducciones
independientes. Los cuatro escenarios adicionales de perspectiva, robo, daño y
negación de Ash también pasaron con las fuentes nuevas.

El paquete pasa de 24.563 a 24.564 entradas estructurales utilizables y de
23.060 a 23.064 fuentes Lua. Estos conteos no miden cobertura de efectos.
El HTML entonces entregado recibió ese paquete sin modificar sus bytes.

El [recibo de publicación](universal-validation/native-feed-1001-publication.json)
comprueba que **todos los objetos Git fuera de `native-rules/` se conservaron**,
incluidos el HTML estable y su manifiesto.

El [informe del navegador](universal-validation/rules-live-1001-report.json)
registra 20 comprobaciones sobre el HTML de entrega: instalación HTTPS real,
análisis de una baraja de 40 cartas, comienzo segundo, robo efectivo, rival
declarado, Ash ofrecida por el motor, reproducciones visuales y restauración
posterior con conexiones externas bloqueadas. No utiliza fixtures del proveedor
ni sustituye el motor. Sigue sin acreditar apertura mediante `file://`.

Una copia limpia del commit `40726342379d6975c1d6e0c64283ded6e464c85b`, sin
cachés previas, ejecutó los siete comandos de comprobación del workflow:
73 pruebas Python aprobadas, el gate nativo y los cuatro escenarios adicionales.
El [informe de ejecución local en frío](universal-validation/native-ci-cold-report.json)
identifica los bytes copiados y cada código de salida. Esta evidencia local no
equivale a una ejecución de GitHub Actions.

## Funcionamiento

1. Reconstruye las revisiones actuales desde el manifiesto del canal. Un modo
   fijado no vuelve silenciosamente a los datos iniciales del repositorio.
2. Si se solicita refrescar, consulta una vez el HEAD de cada repositorio fijo,
   lo convierte en un commit inmutable y obtiene los bytes desde esa revisión.
3. Verifica SQLite, filas/textos, enteros, archivos Lua, objetos Git, fuentes,
   aliases y colisiones explícitas. Una colisión nueva no se resuelve a ciegas.
4. Construye los tres recursos y el manifiesto de forma determinista. Mantiene
   la secuencia si el contenido es idéntico; una revisión nueva la incrementa.
5. Comprueba core y ambos SDK fijados, recursos completos y comportamientos
   nativos con motores nuevos. Una alteración Lua con hashes coherentes que
   cambia la recuperación de Upstart es rechazada por la prueba funcional.
   El productor desplegado conserva sus tres escenarios genéricos y cuatro
   adicionales de perspectiva. El consumidor desde 37.5 añade dos escenarios OCG y
   dos reproducciones nuevas a los tres originales antes de activar un paquete;
   esa ampliación no cambia el productor fijado ni certifica todos los formatos.
   Speed/Rush y políticas observables conservan pruebas funcionales separadas;
   no añaden por sí solos gates nuevos a este publicador ni al instalador.
6. El publicador verifica el informe ligado a esos mismos bytes, conserva el
   árbol ajeno y hace un push normal. Un conflicto o carrera conserva el canal
   publicado y termina con error; no aplica un push forzado.

El publicador de HTML también se corrigió: valida y sustituye sólo sus dos
archivos, conservando el árbol de reglas. No se trasladó esta corrección a otras
ramas sin su correspondiente integración y verificación de la aplicación.

## Ejecución reproducible

Las herramientas no necesitan paquetes Python o npm adicionales. Requieren
Python 3.12, Git y Node con las API utilizadas por el SDK y el verificador.

```sh
git fetch --no-tags --depth=1 origin refs/heads/actualizaciones/analizador-yugioh
mkdir -p .cache/native-rules-job
git show FETCH_HEAD:native-rules/manifest.json > .cache/native-rules-job/base-manifest.json
python tools/prepare_native_rules_update.py --refresh --work-dir .cache/native-rules-job/candidate --base-manifest .cache/native-rules-job/base-manifest.json
node tools/verify_universal_rules_release.mjs --directory .cache/native-rules-job/candidate/release --report .cache/native-rules-job/candidate/verification.json
node tests/universal_core_perspective_native.mjs --packs .cache/native-rules-job/candidate/assets --report .cache/native-rules-job/candidate/perspective-verification.json
python tools/publish_native_rules.py --directory .cache/native-rules-job/candidate/release --validation .cache/native-rules-job/candidate/verification.json --report .cache/native-rules-job/publication.json
```

El último comando es una simulación. `--publish` publica los bytes comprobados.
Cada ejecución usa un directorio nuevo; un staging fallido no se reutiliza ni se
confunde con una publicación. El consumidor del HTML conserva su restauración
y reversión de paquetes compatibles.

## GitHub Actions desplegado y verificado

[update-native-rules.yml](../.github/workflows/update-native-rules.yml) prepara,
verifica y publica cada seis horas para `socramgns/MODERN`. Comparte exclusión
mutua con el publicador de HTML. La ejecución manual permite simulación; la
programada publica sólo después de todos los pasos aprobados.

Se añadió únicamente el workflow a `master` en
`6c52aed74ab3f3b714c3031a6feb1f1319170b50`. El checkout del productor se fijó al
commit probado `6eb628b11d342ef36207ba41d308109203141574`; por ello la rama
predeterminada no necesita recibir el programa de desarrollo para mantener el
canal. Los demás objetos de `master` se conservaron.

Ejecuciones reales con conclusión `success`:

- [Manual 51885599584](https://github.com/socramgns/MODERN/actions/runs/51885599584),
  creada 2026-12-26 a las 02:42:55 UTC, terminada a las 02:44:08.
- [Programada 51926027667](https://github.com/socramgns/MODERN/actions/runs/51926027667),
  creada 2026-12-26 a las 09:07:51 UTC, terminada a las 09:08:56.
- [Programada 51954420494](https://github.com/socramgns/MODERN/actions/runs/51954420494),
  creada 2026-12-26 a las 13:28:19 UTC, terminada a las 13:29:35.
- [Programada 52015614229](https://github.com/socramgns/MODERN/actions/runs/52015614229),
  creada 2026-12-26 a las 22:06:17 UTC, terminada a las 22:07:30; usa el workflow
  regular del commit `76c63ed1fdf0321403c013b4ddac30b12cbdcefe`.
- [Programada 52066357076](https://github.com/socramgns/MODERN/actions/runs/52066357076),
  creada 2026-12-27 a las 06:03:22 UTC, terminada a las 06:04:36; mismo commit regular.
- [Programada 52117039256](https://github.com/socramgns/MODERN/actions/runs/52117039256),
  creada 2026-12-27 a las 13:40:13 UTC, terminada a las 13:41:15; mismo commit regular.

- [Programada 52181311625](https://github.com/socramgns/MODERN/actions/runs/52181311625),
  creada 2026-12-27 a las 22:28:57 UTC y terminada a las 22:30:10 con
  conclusión `success` desde el mismo workflow regular. Su publicación 1006
  se conserva separada de la referencia usada para construir el HTML.

- [Programada 52244029629](https://github.com/socramgns/MODERN/actions/runs/52244029629),
  creada 2026-12-28 a las 07:00:03 UTC y terminada a las 07:01:20 con éxito.
- [Programada 52401815329](https://github.com/socramgns/MODERN/actions/runs/52401815329),
  creada 2026-12-28 a las 22:45:00 UTC y terminada a las 22:46:13 con éxito.
- [Programada 52472766962](https://github.com/socramgns/MODERN/actions/runs/52472766962),
  creada 2026-12-29 a las 07:26:23 UTC y terminada a las 07:27:45 con éxito.
  Las tres usan el mismo workflow regular `76c63ed…`; en ese punto el registro
  reunía nueve ejecuciones programadas y una manual completadas correctamente.
  Aquella comprobación conservó la secuencia 1007: una ejecución correcta no
  implica publicar un paquete nuevo cuando las fuentes no cambian.

- [Programada 52604186603](https://github.com/socramgns/MODERN/actions/runs/52604186603),
  creada 2026-12-29 a las 20:11:32 UTC y terminada a las 20:12:49 con éxito.
- [Programada 52698181951](https://github.com/socramgns/MODERN/actions/runs/52698181951),
  creada 2026-12-30 a las 06:52:24 UTC y terminada a las 06:53:35 con éxito.
  Ambas usan el mismo workflow regular. El registro actual conserva once
  ejecuciones programadas y una manual con éxito; una ejecución sin cambios de
  fuentes no implica otra secuencia publicada:
  [evidencia actual](universal-validation/378/native-workflow-runs.json).

El cron habitual es `23 */6 * * *`. El cron temporal de arranque se retiró en
`76c63ed1fdf0321403c013b4ddac30b12cbdcefe`, ya publicado en `master`, sin cambiar
el productor fijado. GitHub puede retrasar las tareas programadas; no se promete
una hora exacta de disponibilidad. Un error de obtención, validación o publicación
no autoriza a sobrescribir el canal previo ni a forzar un push.

Las regresiones actuales no certifican todas las cartas, partidas o formatos.
El HTML nuevo coordina catálogo de interfaz, datos y Lua en una transacción y
comprueba su coherencia antes de analizar. Siguen abiertos el corpus amplio de
regresiones, los escenarios generales y los restantes criterios de
[aceptación global](OBJETIVO_UNIVERSAL.md). La puntuación competitiva continúa
provisional.
