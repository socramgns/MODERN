# Estado del motor general

La base aceptada sigue siendo R37. La rama local `desarrollo/analizador-universal`
añade un motor nativo dentro de un único HTML de desarrollo. No se ha publicado
esta integración ni se ha modificado la licencia global de la aplicación.

## Avance verificable

- Motor WASM API 11.0, SDK corregido y fuentes de efectos Lua fijadas por commit.
- 24.575 registros conservados con procedencia; 24.563 entradas tienen datos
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
- Reproductores en los contenedores originales Alpha1285, con comprobación nueva
  antes de mostrar cada vídeo y descarte de contexto obsoleto.
- Actualización conjunta de datos y Lua del motor: descarga desde un commit fijo,
  comprobación del paquete completo, tres escenarios nativos con reproducciones
  nuevas, guardado transaccional y sustitución del motor después de guardar.
  Incluye importación de paquetes, restauración al reabrir, revisión automática
  cada seis horas mientras la página está abierta y reversión de versión.
- La puntuación competitiva permanece provisional.

El modo nuevo es un escenario de práctica: primer turno TCG moderno, cinco cartas
físicas y orden restante explícito, campo/mano/mazo rivales vacíos y sin respuestas
opcionales rivales. No implementa todavía iniciar segundo ni continuar escenarios
avanzados del motor anterior. La pertenencia técnica a una base no certifica un
pool oficial ni una fecha de legalidad.

## Trabajo que sigue abierto para el objetivo completo

1. **Publicación y mantenimiento del canal de reglas.** El generador de paquetes
   y su consumidor están implementados. Todavía no se ha publicado un feed nativo
   de producción: las pruebas del proveedor usan respuestas HTTP identificadas
   expresamente como fixtures locales. Falta automatizar su producción, revisión
   y publicación con fuentes nuevas, ampliar sus regresiones y coordinar la
   versión del catálogo de interfaz con la de los datos del motor. Una revisión
   del catálogo por sí sola no instala efectos. El actualizador de reglas admite
   datos y Lua compatibles con el mismo core/SDK; cambiar el núcleo exige otro
   HTML revisado, descargado y abierto por el usuario.
2. **Escenarios generales.** Inicio segundo, campos declarados con historia
   acreditada, decisiones rivales obligatorias, búsqueda adversarial y varios
   turnos. El core debe seguir decidiendo legalidad; el buscador debe explorar y
   declarar correctamente las alternativas y los límites.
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
   resolver la situación de los datos técnicos antes de una publicación conjunta.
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
python tools/build_universal_rules_release.py --sequence 2
node tests/universal_rules.cjs
python tools/build_universal_sources.py
python tools/build_universal_html.py --base /workspace/Analizador_YuGiOh_R37.html --source-archive .cache/universal/corresponding-source.tar.gz
python tests/universal_html_browser.py
python tests/universal_rules_browser.py
```

El recibo `.receipt.json` acompaña al HTML y vincula su hash con el SDK, el core,
los paquetes y los módulos fuente. El informe `.cache/universal/html-browser-report.json`
indica el resultado de la integración, el HTML exacto probado y su modo de acceso.
El informe `.cache/universal/rules-browser-report.json` distingue las instalaciones
reales en IndexedDB y ejecuciones WASM de las respuestas de red simuladas. Un 404
del canal de reglas se informa como canal todavía no publicado; no se presenta
como una actualización instalada. La reversión conserva el límite de secuencia
alcanzado y una pestaña obsoleta no puede pisar las versiones de otra pestaña.
Chromium gestionado bloqueó `file://`; se prueba mediante HTTP local con solicitudes
externas bloqueadas, sin cambiar la política del navegador. La apertura directa
como archivo sigue pendiente de verificación en un navegador que la permita.

El 90,625 % histórico significaba 29/32 criterios de una lista limitada de R37.
No es un porcentaje del analizador universal. El porcentaje global sigue sin
asignarse: falta un corpus representativo y criterios de aceptación globales que
permitan medirlo sin mezclar registros de datos, efectos y pruebas manuales.
