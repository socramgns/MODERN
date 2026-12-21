# Motor general: fuentes, avisos y alcance del prototipo

Esta integración es un prototipo privado. Preparar los avisos y las fuentes de sus componentes no autoriza su publicación ni decide la licencia de la aplicación. `applicationLicenseChanged` permanece en `false`; no se ha aplicado una licencia AGPL global al proyecto.

| Componente | Origen fijado | Licencia o situación |
| --- | --- | --- |
| Wrapper `ocgcore-wasm@0.1.7` | `n1xx1/ocgcore-wasm`, commit `70003ac4ffc55c32f4061d405a926a693ee2cc6a` | MIT, texto original incluido |
| Core EDOPro | `edo9300/ygopro-core`, commit `1e3bcfd95560eea7bddd00ef79a13b247d9a6585` | AGPL-3.0-or-later, `LICENSE` y `COPYING` originales incluidos |
| Lua | `lua/lua`, commit `6e22fedb74cf0c9b6656e9fce8b7331db847c605` | Aviso permisivo original en `lua.h`, incluido íntegro |
| CardScripts | `ProjectIgnis/CardScripts`, commit `9351f16e30d5eb55787a864dcbb91707b556624e` | AGPL-3.0-or-later; README y COPYING originales incluidos |
| Base técnica de cartas | `ProjectIgnis/BabelCDB`, commit `b8268f3d719c358f7151892afddce82fb24a86a7` | No se estableció una licencia en la captura examinada; no se infiere la del motor ni la de la aplicación |

Los avisos de autor y licencias se conservan dentro de los archivos originales. Yu-Gi-Oh! pertenece a sus titulares; el proyecto no afirma afiliación ni respaldo de Konami o Shueisha.

## Qué contiene el archivo de fuentes

`tools/build_universal_sources.py` prepara `.cache/universal/corresponding-source.tar.gz` y su manifiesto. Extrae únicamente blobs rastreados de los tres commits fijados de wrapper, core y Lua. Conserva el árbol del build en `upstream-wrapper/cpp/ygo/lua/src`; no copia carpetas `.git`, archivos sin seguimiento, variables de entorno, credenciales ni claves privadas.

`patched-sdk/` conserva todas las fuentes TypeScript originales con los parches actuales, el entry point local y el loader sync publicado. Los recibos relacionan cada parche con sus hashes original/modificado y con los bundles construidos. `integration/` añade una lista explícita de los módulos nuevos del motor y sus generadores. El inventario no pretende incluir toda la aplicación histórica ni certificar que una futura distribución combinada satisface por sí sola todas las obligaciones de licencia.

Los 23.060 archivos Lua de CardScripts están como texto fuente en el recurso separado y embebible `scripts.json.gz`; se conservan sus rutas originales, aliases explícitos y los hashes del índice `script-sources.json`. No se duplican esos aproximadamente 48 MB de texto dentro del archivo de fuentes nativas. `cardscripts/separate-source-asset.json` identifica el recurso por commit, tamaño y hash: para disponer de todas esas fuentes también hay que conservar ese recurso y su índice. Un enlace externo al repositorio no sustituye el recurso de fuentes que acompaña al HTML.

## Procedencia y límites de verificación

El tarball npm se comprobó contra su SRI SHA-512. El subject del payload SLSA público coincide con ese tarball y nombra el commit del wrapper; sus gitlinks fijan los commits del core y Lua. El archivo conserva el bundle público SLSA y su payload decodificado, sin URLs de acceso firmado del transporte del registro. **No se verificó independientemente la firma de la attestation.**

El WASM sync utilizado es el publicado, SHA-256 `bb866e4a06c5607f0bb297df66c1500783e0e1469e8834d97f58e7a2505eda6c`. El loader sync tiene SHA-256 `30aff3c609832a05d4c1a468849f6c40d14c24bcf64ccbfc58be8969c3277351`. No se recompiló localmente ese WASM y no se afirma reproducibilidad bit a bit. Sí se comprueban los hashes de los recursos y del archivo de fuentes; una coincidencia de hashes no demuestra conformidad de todas las reglas ni de todas las cartas.

## Cómo reconstruir los componentes

El workflow y los scripts originales se incluyen sin modificar. El workflow publicado usa **Emscripten 4.0.9**; el repositorio fija **Node 26.7.0**, `packageManager: pnpm@12.0.0` y `pnpm-lock.yaml`. También se necesitan las herramientas del SDK Emscripten, su compilador C++ y Closure Compiler, además del shell Bash. Las fuentes Lua se compilan como C++ con las opciones de excepciones del script original. La disponibilidad de esas herramientas externas no se incluye en el archivo ni se ha validado aquí una recompilación del WASM.

Desde el árbol extraído, con esas herramientas preparadas, el build original es:

```sh
cd upstream-wrapper
bash scripts/build.sh
pnpm install --frozen-lockfile
pnpm run build:lib
pnpm run build:types
```

El script original genera las variantes sync y JSPI; el prototipo utiliza únicamente sync. No actualizar los submódulos a sus ramas remotas: sus contenidos ya se incluyen en los commits indicados.

Los bundles locales del SDK modificado se generan con **esbuild 0.25.12**, sin minificación, desde el directorio `patched-sdk/`:

```sh
esbuild entry.ts --bundle --format=iife --platform=browser --target=es2022 --external:node:* --outfile=sdk.browser.js
esbuild entry.ts --bundle --format=esm --platform=node --target=es2022 --external:node:* --outfile=sdk.node.mjs
```

El loader publicado usa `import.meta`; esbuild advierte que el IIFE lo deja vacío. El parche exige un WASM embebido y suministra un `locateFile` sin red, evitando que esa ruta dependa de una URL de script. Esa advertencia no se oculta ni se presenta como una prueba de navegador; el bundle se comprueba además ejecutándolo.

Para preparar y verificar el archivo de fuentes en el repositorio de desarrollo:

```sh
python tools/build_universal_assets.py
python tools/build_universal_sources.py --self-test
python tools/build_universal_sources.py
python tools/build_universal_sources.py --verify
```

Los generadores leen las capturas locales fijadas y no descargan ni publican nada. El manifiesto se escribe después del archivo para que un consumidor pueda rechazar inventarios o hashes distintos. Si cambia un módulo o un parche, hay que reconstruir sus bundles, recibos, fuentes y HTML antes de entregar ese conjunto.

## Antes de distribuir

La integración de componentes AGPL y la situación de licencia de los datos técnicos requieren una revisión concreta de la distribución y del acceso a las fuentes correspondientes. El archivo preparado facilita esa revisión; no la da por aprobada. La versión estable previa conserva su entrega y la puntuación competitiva continúa siendo provisional.
