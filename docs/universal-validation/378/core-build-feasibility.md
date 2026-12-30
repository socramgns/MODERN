# Viabilidad de compilar el core e7 y migrar su canal

Evaluación de archivos y herramientas, sin instalación, descarga, compilación, pruebas de conformidad ni publicación. El WASM y el HTML entregado permanecen iguales. El informe estructurado con hashes es `core-build-feasibility.json`.

## Resultado

La compilación es técnicamente viable, pero este entorno aún no tiene el toolchain necesario. Tampoco basta cambiar un binario: el canal desplegado está ligado al core/SDK antiguo y debe seguir funcionando para el HTML 37.7.

La referencia propuesta es core `e7f3e9b461c09c1aca63a291883bb33ac21d6f58`, padre directo de `1e3bcfd95560eea7bddd00ef79a13b247d9a6585`. La comparación previamente capturada sólo cambia una condición de `field::is_player_can_discard_deck_as_cost` en `field.cpp`, con API 11.0. Esta evaluación no ejecuta esa corrección ni acredita su distribución en un cliente EDOPro concreto.

## Herramientas y fuentes comprobadas

| Elemento | Estado observado | Requisito de la fuente |
| --- | --- | --- |
| Emscripten `emcc`/`em++` | No encontrados en PATH | 4.0.9 |
| clang/clang++, CMake, Ninja | No encontrados en PATH | El wrapper llama directamente a em++; no requiere CMake/Ninja |
| Node | 24.19.0 | `.node-version`: 26.7.0 |
| pnpm | 11.25.0 | `packageManager`: 12.0.0 |
| esbuild local del SDK | 0.25.12 por ruta absoluta | 0.25.12, distinto de 0.28.0 del lock upstream |
| Java | OpenJDK 21.0.12.1 | Closure Compiler debe verificarse con el Emscripten fijado |
| g++ / make / Bash / Git | Presentes | g++ 14.2.0 permite preparar posteriormente referencia nativa |
| Wrapper | HEAD 70003, limpio | Gitlink `cpp/ygo` apunta a 1e3 |
| Core separado | HEAD 1e3, limpio | Objeto e7 todavía no local |
| Lua separado | HEAD 6e22, Lua 5.4.8 | Preservar esa revisión salvo cambio explícito |
| Árbol `wrapper/cpp/ygo` | Vacío: 48 fuentes faltantes | Poblar un árbol aislado, sin alterar capturas |
| Archivo de fuentes actual | Contiene los 49 inputs del script | Sólo corresponde al core 1e3 |

`git -C wrapper/cpp/ygo rev-parse HEAD` devuelve el padre wrapper porque no existe checkout de submódulo; no prueba que el core esté poblado.

Fuentes de las fijaciones: `/workspace/universal-research/ocgcore-wrapper/.github/workflows/build.yaml:7`, `.node-version:1`, `package.json:53` y `scripts/build.sh:12`. El script produce JSPI y después sync mediante dos llamadas a em++; la aplicación usa sólo sync. Usa Closure, excepciones WASM, memoria importada/creciente y los exports nativos enumerados. Retirar JSPI para un build reducido requeriría documentar otro script y su hash.

## Secuencia concreta pendiente

1. Preparar un árbol de construcción aislado y obtener Emscripten 4.0.9 con su revisión/manifest, hashes de LLVM/Binaryen/Closure y versiones de Java/Python. Fijar imagen de SO, arquitectura, ambiente permitido y comandos efectivos. El workflow upstream usa `ubuntu-latest` y tags de actions; eso no fija por sí solo una reproducción histórica hermética.
2. Reconstruir primero las fuentes originales wrapper 70003 + core 1e3 + Lua 6e22. Ejecutar `bash scripts/build.sh`. Comparar el WASM y el loader publicados; si difieren, registrar la diferencia sin afirmar reproducción bit a bit.
3. Obtener el objeto exacto e7 desde el mismo repositorio del core, verificar padre, árbol, diff y gitlink Lua. Mantener explícito que el wrapper original aún fija 1e3: documentar un override de core verificable o crear un commit derivado que sólo actualice el gitlink. Cambiar únicamente `CORE` en el colector actual fallaría su validación del grafo.
4. Compilar e7 con el mismo script/toolchain; conservar juntos `ocgcore.sync.wasm` y `ocgcore.sync.mjs`. Guardar log, entradas, versiones y hashes de ambos resultados. La attestation del npm original no describe este binario nuevo: necesita su recibo de procedencia propio.
5. Conservar los cuatro parches TypeScript actuales, comprobados contra sus hashes originales/modificados, y `entry.ts`. Incorporar el loader recién generado en una copia aislada del SDK y reconstruir IIFE browser y ESM Node con esbuild 0.25.12. El hash del SDK browser forma parte del binding; el de Node se registra aparte como artefacto ejecutado.
6. Preparar un runner nativo del mismo core/Lua y comparar transcripciones contra WASM. Añadir una regresión real de coste redirigido a destierro y repetir corpus y replays nuevos. No se encontró un runner de referencia C/C++ en `tools/` o `tests/`; los tests llamados “native” actualmente ejecutan el WASM.
7. Después de verificar, actualizar recibos, hashes, colector de fuentes, grafo y avisos; reconstruir fuentes, bindings y HTML. El conjunto 37.7 y sus pruebas quedan identificados por sus hashes originales.
8. Implementar y verificar el canal compatible explicado abajo; actualizar productor y workflow sólo al terminar esa migración.

Build de los bundles del SDK, planificado y no ejecutado aquí:

```sh
esbuild entry.ts --bundle --format=iife --platform=browser --target=es2022 --external:node:* --outfile=sdk.browser.js
esbuild entry.ts --bundle --format=esm --platform=node --target=es2022 --external:node:* --outfile=sdk.node.mjs
```

La reproducción del paquete upstream completo añade `pnpm install --frozen-lockfile`, `pnpm run build:lib` y `pnpm run build:types` con sus fijaciones propias. No reemplazar estos bundles locales sin conservar las medidas de ownership de setcodes, liberación de callbacks, seguridad Lua, rechazo de mensajes parciales y parsing estricto de consultas/respuestas.

## Migración que conserva el HTML ya entregado

El binding tiene seis campos: `coreHash`, `sdkHash`, `scriptsCommit`, `scriptsManifestHash`, `cardDataHash`, `protocolVersion`. El cambio binario modifica como mínimo `coreHash`; el loader nuevo puede modificar también `sdkHash`. API 11.0 o un texto idéntico de protocolo no elimina esa incompatibilidad.

`prepare_native_rules_update.py:89`, `publish_native_rules.py:217` y `universal-rules-validation.js:27` rechazan cambiar el core/SDK en un paquete del canal. El HTML 37.7 fija la rama `actualizaciones/analizador-yugioh` y `native-rules/manifest.json` en `universal-rules-transport.js:5`. Reemplazar ese manifiesto por e7 dejaría sus futuras actualizaciones incompatibles, aunque conserve su paquete ya instalado.

La opción recomendada es conservar ese canal y abrir una rama versionada para la nueva familia de core, con el mismo layout `native-rules/`. Sólo el HTML nuevo apuntaría a ella. Hace falta parametrizar con allowlist productor/transporte y mantener exclusión entre publicadores.

El nuevo canal tampoco se inicia copiando 1007 y cambiando el core. Su primer paquete necesita bootstrap: base que conserve los mismos objetos fuera de `native-rules/`, sin el paquete nativo antiguo; `previous()` admite una base de aplicación sola (`publish_native_rules.py:156`). El primer release nuevo se construye con secuencia inicial explícita y se valida antes de publicar. No se borra ni reescribe la rama antigua.

El workflow desplegado en master `76c63ed…` ejecuta productor inmutable `6eb628…`, ambos del core viejo. Sustituir sólo ese pin no es una migración compatible. Mantener productor legado y añadir productor nuevo fijado, o un workflow dual con bases y validación aisladas, conserva ambos clientes. El cron seguirá siendo una ejecución comprobable, no una promesa de hora exacta.

Proteger todos los modos/objetos/rutas fuera del prefijo, incluidos los dos actuales:

| Ruta | Git blob preservado |
| --- | --- |
| `Analizador_YuGiOh.html` | `a8f3b398eaf36c799c18c5212f53cb88a704f0b0` |
| `app-version.json` | `71effe47504621b353631dee93de698257ebe547` |

Usar commits normales y comprobación de carrera, sin push forzado. No confundir estos blobs del canal compartido con el HTML de desarrollo 37.7 `8e837cca…`.

También se necesita namespace de almacenamiento por familia compatible o migración validada: dos HTML del mismo origen pueden encontrar claves IndexedDB y high-water comunes. Preservar estado legado, evitar activar un paquete de otro core, y comprobar restauración, rollback, pestañas obsoletas e historias. Una historia con otro binding exige ejecución nueva; no debe relabelarse.

## Límites

No se instaló nada, no se obtuvieron binarios de terceros, no se aplicó el parche, no se compiló, no se ejecutaron suites ni se cambió un canal/HTML. Se verificaron archivos y versiones de herramientas. Esta corrección no resuelve la consulta individual Xyz, los formatos/plataformas pendientes ni la calidad estratégica de las cinco jugadas; no permite declarar cierre universal o porcentaje.
