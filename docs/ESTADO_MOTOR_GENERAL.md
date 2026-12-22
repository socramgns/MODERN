# Estado del motor general

La base aceptada sigue siendo R37. La rama `desarrollo/analizador-universal`
añade un motor nativo dentro de un único HTML de desarrollo. El HTML nuevo se
entrega como archivo de desarrollo; su código no sustituye la publicación estable.
El canal compatible de datos y Lua sí está publicado, con su fuente completa y
avisos, sin cambiar la licencia global de la aplicación.

El cierre del **proyecto completo** se controla en
[OBJETIVO_UNIVERSAL.md](OBJETIVO_UNIVERSAL.md). Los avances de una revisión o
suite no sustituyen esa aceptación global.

## Avance verificable

- Motor WASM API 11.0, SDK corregido y fuentes de efectos Lua fijadas por commit.
- Captura incorporada al HTML: 24.575 registros conservados con procedencia; 24.563 entradas tienen datos
  estructurales utilizables y 12 quedan excluidas por carecer de tipo de carta.
  Esas cifras **no son una medición de efectos comprobados**.
- 23.060 archivos Lua con hashes y resolución explícita de nombres duplicados.
- Ejecución nativa comprobada para robo y recuperación de LP de Upstart Goblin,
  materiales Xyz de Utopia y todas las ordenaciones de tres cartas de Fruits of
  Kozaky's Studies. La ausencia de scripts y la alteración de trazas se rechazan.
- Búsqueda acotada por historial completo de respuestas. Cada resultado se vuelve
  a ejecutar; las consultas de campo no se usan para fusionar estados internos
  que podrían tener costes, límites de uso o historia diferentes.
- Agrupación de resultados visibles repetidos al presentar hasta cinco jugadas.
  Una búsqueda sin resultados conserva su incertidumbre.
- Inicio primero o segundo con el motor nativo. Al empezar segundo se graba el
  primer turno rival bajo una política explícita de pase y el motor roba la sexta
  carta de la secuencia física declarada. Campo, LP y métricas se muestran desde
  el punto de vista del jugador elegido.
- Importación de baraja, mano y orden rivales completos. Las respuestas nativas
  pueden explorarse como ramas condicionadas, incluidas negaciones reales de Ash
  Blossom con su coste. Esto no es búsqueda minimax ni garantía frente a todas
  las respuestas. Los vídeos avisan cuando el rival pasa una respuesta ofrecida.
- Reproductores en los contenedores originales Alpha1285, con comprobación nueva
  antes de mostrar cada vídeo y descarte de contexto obsoleto.
- Actualización conjunta de datos y Lua del motor: descarga desde un commit fijo,
  comprobación del paquete completo, tres escenarios nativos con reproducciones
  nuevas, guardado transaccional y sustitución del motor después de guardar.
  Incluye importación de paquetes, restauración al reabrir, revisión automática
  cada seis horas mientras la página está abierta y reversión de versión.
- La puntuación competitiva permanece provisional.
- Paquete real posterior **1001** publicado mediante el nuevo publicador:
  24.564 entradas utilizables y 23.064 fuentes Lua. Los hashes y las pruebas están
  en [el informe de publicación](universal-validation/native-feed-1001-publication.json).
  El mismo HTML lo descargó y realizó análisis y reproducciones con ese paquete:
  [20 comprobaciones reales](universal-validation/rules-live-1001-report.json).

El modo nuevo explora el primer turno propio de un escenario TCG moderno,
comenzando primero o segundo, con cinco cartas físicas y orden restante explícito.
El rival puede estar vacío para practicar o tener una baraja, mano y orden
completamente declarados. Al empezar segundo el turno previo se reproduce con
pases de fase y declinaciones opcionales; no se inventa una jugada previa rival.
Los campos previos e historias de invocación de escenarios avanzados siguen sin
convertirse al motor general. La pertenencia técnica a una base no certifica un
pool oficial ni una fecha de legalidad.

## Trabajo que sigue abierto para el objetivo completo

1. **Mantenimiento del canal de reglas.** La cadena de obtención de fuentes
   inmutables, generación, validación y publicación está implementada y publicó
   realmente la revisión 1001. El workflow programado está preparado, pero su
   integración y ejecución en la rama predeterminada de GitHub siguen pendientes;
   no se declara activo por existir el YAML. Los publicadores de aplicación y
   reglas preservan ahora el canal ajeno en el código corregido. Ver
   [automatización y evidencias](AUTOMATIZACION_REGLAS_NATIVAS.md).
   Falta acreditar la ejecución programada, ampliar las regresiones y coordinar
   la versión del catálogo de interfaz con la de los datos del motor. Una revisión
   del catálogo por sí sola no instala efectos. El actualizador de reglas admite
   datos y Lua compatibles con el mismo core/SDK; cambiar el núcleo exige otro
   HTML revisado, descargado y abierto por el usuario.
2. **Escenarios generales.** Campos previos con historia acreditada, generación
   de un primer turno rival distinto del pase, búsqueda adversarial y varios
   turnos propios. Las decisiones obligatorias se pueden explorar en escenarios
   rivales declarados, pero permanecen como huecos si sólo se autorizaron pases.
   El core decide legalidad; las ramas observadas no prueban una estrategia que
   gane contra todas las respuestas.
3. **Calidad y alcance de las recomendaciones.** Ampliar objetivos y casos reales
   de barajas, presupuestos y criterios de interacción. Los recursos, ATK y daño
   observados no prueban las cinco mejores jugadas globales ni una tasa de victoria.
4. **Formatos y procedencia oficial.** Reglas, pools fechados y mapas de identidad
   por región/plataforma para los formatos pretendidos; Skills, desbloqueos y
   Legend cuando corresponda. No se trasladan automáticamente las reglas TCG.
5. **Validación de producto.** Casos diversos de costes, cadenas, restricciones,
   límites por turno, historial de invocación y efectos nuevos; navegadores y
   dispositivos físicos representativos, además de lectores de pantalla reales.
   Las pruebas virtuales no sustituyen estas últimas evidencias.
6. **Distribución revisada.** Conservar fuentes y avisos AGPL del core/scripts y
   resolver la situación de los datos técnicos antes de publicar conjuntamente
   el nuevo programa completo.
   El archivo incluye recursos de fuentes para facilitar esa revisión; prepararlos
   no constituye una aprobación de distribución ni relicencia toda la aplicación.

El core fijado tiene un fallo en su API de consulta individual de materiales Xyz.
Se conservan sus códigos ordenados consultados desde el anfitrión; no se inventan
propietario, estado ni historia de cada material. El core sí ejecuta la invocación
y sus respuestas; las pruebas de Utopia comprueban su reproducción nativa.

## Comprobación y construcción

Los generadores sólo leen capturas locales fijadas; no publican nada:

```sh
python tools/build_universal_assets.py --db-dir /workspace/universal-research/babel-b8268f3d --scripts-dir /workspace/universal-research/CardScripts
python tests/universal_assets.py --pack-dir .cache/universal
node tests/universal_core_native.mjs
node tests/universal_core_search_native.mjs
node tests/universal_core_scenario.cjs
node tests/universal_core_perspective_native.mjs
python tools/build_universal_rules_release.py --sequence 2
node tests/universal_rules.cjs
python tools/build_universal_sources.py
python tools/build_universal_html.py --base /workspace/Analizador_YuGiOh_R37.html --source-archive .cache/universal/corresponding-source.tar.gz
python tests/universal_html_browser.py
python tests/universal_rules_browser.py
python tests/universal_turn_browser.py
python tests/universal_rules_live.py --commit 32701e96952ce3d71e222409c8b57b58001aab88 --sequence 1001
```

El recibo `.receipt.json` acompaña al HTML y vincula su hash con el SDK, el core,
los paquetes y los módulos fuente. El informe `.cache/universal/html-browser-report.json`
indica el resultado de la integración, el HTML exacto probado y su modo de acceso.
El informe `.cache/universal/rules-browser-report.json` distingue las instalaciones
reales en IndexedDB y ejecuciones WASM de las respuestas de red simuladas. Un 404
del canal de reglas se informa como canal todavía no publicado; no se presenta
como una actualización instalada. `.cache/universal/rules-live-report.json`
comprueba el proveedor real, sin sustituir respuestas HTTP. La reversión conserva
el límite de secuencia alcanzado y una pestaña obsoleta no puede pisar las versiones
de otra pestaña. Chromium gestionado bloqueó `file://`; se prueba mediante HTTP
local sin cambiar la política del navegador. Las pruebas de integración bloquean
las conexiones externas; la prueba del canal real permite únicamente su API y
los recursos del commit esperado. La apertura directa
como archivo sigue pendiente de verificación en un navegador que la permita.

El 90,625 % histórico significaba 29/32 criterios de una lista limitada de R37.
No es un porcentaje del analizador universal. El porcentaje global sigue sin
asignarse: falta un corpus representativo y criterios de aceptación globales que
permitan medirlo sin mezclar registros de datos, efectos y pruebas manuales.

La publicación inicial del canal ocurrió después de construir el HTML probado.
Por eso su recibo conserva `nativeRulesFeedPublished:false` como estado al crear
ese archivo; el evento posterior y su comprobación HTTPS están registrados en
`docs/universal-validation/native-feed-publication.json` y `rules-live-report.json`.
El cliente consulta el canal real en ejecución, sin depender de ese dato histórico.
