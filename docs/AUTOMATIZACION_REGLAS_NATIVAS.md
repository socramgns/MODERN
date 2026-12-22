# Producción mantenible de datos y efectos

La descarga e instalación en el HTML y la producción del canal son procesos
distintos. El consumidor ya funciona; estas herramientas implementan la cadena
de producción sin cambiar el núcleo ni las posiciones visuales.

## Evidencia actual

Se ejecutó la cadena con fuentes reales nuevas: BabelCDB
`816ab2181db0648482e90901ed74c1a5e43c30d6` y CardScripts
`b6451e3ea8f8341b3518f622a77ed2799842b88c`. El publicador nuevo publicó la
secuencia **1001**, commit `32701e96952ce3d71e222409c8b57b58001aab88`, después
de validar el paquete y ejecutar tres regresiones nativas y tres reproducciones
independientes. Los cuatro escenarios adicionales de perspectiva, robo, daño y
negación de Ash también pasaron con las fuentes nuevas.

El paquete pasa de 24.563 a 24.564 entradas estructurales utilizables y de
23.060 a 23.064 fuentes Lua. Estos conteos no miden cobertura de efectos.
El HTML de entrega conserva sus bytes: recibe el nuevo paquete por el canal.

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

## Estado de GitHub Actions

[update-native-rules.yml](../.github/workflows/update-native-rules.yml) prepara,
verifica y publica cada seis horas para `socramgns/MODERN`. Comparte exclusión
mutua con el publicador de HTML. La ejecución manual permite simulación; la
programada publica sólo después de todos los pasos aprobados.

**La ejecución programada todavía no está acreditada.** El workflow se preparó
en la rama de desarrollo y no se ha integrado en `master`. GitHub requiere el
workflow en la rama predeterminada para ejecutar su programación. No hay un
ID de ejecución exitosa que permita declararlo activo. La integración debe
conservar y verificar la aplicación de destino; no consiste en sobrescribir
el HTML estable con el prototipo ni en ignorar su huella de construcción.

Las regresiones actuales no certifican todas las cartas, partidas o formatos.
La coordinación entre catálogo de interfaz y datos nativos, los escenarios
generales y los restantes criterios de [aceptación global](OBJETIVO_UNIVERSAL.md)
siguen abiertos. La puntuación competitiva continúa provisional.
