# Auditoría de cierre universal: corte del 31 de diciembre de 2026

**Resultado: el objetivo completo todavía no está terminado. No hay un porcentaje
global defendible.** El producto solicitado es un HTML único, con disposición
Alpha1285, barajas creadas o importadas, actualización automática compatible y
hasta cinco recomendaciones útiles reproducidas visualmente. La matriz de
[aceptación global](OBJETIVO_UNIVERSAL.md) conserva 17 criterios: cinco demostrados
en su alcance medido y doce parciales. Ese recuento no equivale a 29 % de avance:
los criterios tienen tamaños y dificultades diferentes.

## Archivo realmente entregado y código en desarrollo

Se volvieron a leer los bytes del HTML del repositorio y de la carpeta de entrega.
Ambos siguen siendo **37.8**, 32.400.764 bytes y SHA-256
`f8dfa216032be47b42cc38423d74eebadf10fabf15816926d42929fd84cfec57`.
Su [validación](universal-validation/378/artifact-validation.json) registra 14
suites de navegador y 337 comprobaciones sobre ese mismo archivo. La
[descarga inmutable](https://raw.githubusercontent.com/socramgns/MODERN/c6679c1686b37a356f197e192a21a4c4d6f67bc9/Analizador_YuGiOh.html)
conserva su identidad; no contiene automáticamente todas las mejoras posteriores.

El código 37.9 está en `7971a341ed65b099685ba14bc640902d24d9d7b1`.
Ya implementa el motor corregido, consulta real de materiales Xyz, separación de
familias de actualización, declaraciones diferenciadas, mayor cobertura de
decisiones propias y reparto de búsqueda entre acciones rivales. Los candidatos
intermedios no son una entrega final 37.9 validada. Las pruebas de otros archivos
o del core anterior no se transfieren al motor nuevo.

## Bloqueo de regresión encontrado en este corte

El [informe conservado de la validación incompleta](universal-validation/379/source-validation-incomplete-at-audit.json)
tiene SHA-256 `d5991e0b866380491cb4d2fd64d9bea3e61ae49440de8930a7b6b960bee5f1d5`
y `pass:false`. Registra 27 suites de modelos aprobadas y once suites nativas
intentadas: diez aprobadas y una fallida. No se presenta como una validación
completa de las 17 suites previstas.

La prueba [adversarial nativa](../tests/universal_core_adversarial_native.mjs#L86)
falla al exigir que el árbol de respuestas de Ash Blossom esté completo y
acredite el valor de su comparación finita. Las cuatro comprobaciones anteriores
de esa ejecución pasan, incluida la negación y el descarte reales; eso no salva
la comprobación fallida. No hubo cambios de fuentes durante el comando. La causa
del resultado incompleto debe diagnosticarse; el registro no permite atribuirla
sin más al core, al presupuesto o a una interrupción del entorno.

También faltan las pruebas del HTML final 37.9 y de convivencia entre ambas
familias en el navegador. Un resultado positivo de modelos o del productor
automático no sustituye esas pruebas.

## Qué funciona y qué falta para aceptar el producto completo

| Área | Evidencia actual | Trabajo necesario para cerrarla |
| --- | --- | --- |
| Visual y reproducciones | 37.8 conserva los puntos de geometría medidos a 1366/390 píxeles, herramientas cerradas y reproducciones nuevas verificadas. | Conservar y repetir esas garantías en el HTML final nuevo y en los entornos admitidos. |
| Cualquier baraja y efectos | Hay core nativo, datos, Lua y escenarios reales de costes, restricciones, cadenas, Spark, Spirit y Melody. | Ampliar las barajas e interacciones de aceptación y cerrar las decisiones que siguen sin resolución demostrada. Tener un script no demuestra que el analizador encuentre o evalúe sus jugadas. |
| Decisiones propias y rival | 37.9 amplía las políticas a 14 tipos de solicitud, incluido declarar carta, y corrige los materiales Xyz en código y pruebas focalizadas. | Empaquetar y verificar ese código. En políticas propias siguen sin admitirse siete clases de selección, tributos, contadores, sumas y ordenación; las tablas son fijas y sin memoria ni síntesis. Resolver la regresión abierta de Ash. |
| Cinco mejores recomendaciones | Se muestran hasta cinco líneas descubiertas, clasificadas por recursos o daño y reproducidas otra vez. | Evaluar utilidad, diversidad y clasificación frente a referencias con barajas variadas. La búsqueda acotada puede encontrar menos de cinco o ninguna aunque exista una continuación; no está acreditada la promesa para cualquier baraja. No se exige demostrar optimalidad matemática ilimitada. |
| Información rival | Hay exploración adversarial declarada y comparación de hasta cinco tablas en hasta diez alternativas explícitas, durante un turno propio. | Ampliar decisiones, memoria, objetivos, horizontes y alternativas justificadas sin atribuir información oculta. Una respuesta favorable no debe presentarse como garantía. |
| Formatos | Ejecución técnica para TCG Advanced, TCG Traditional, OCG moderno, Speed Duel sin Skills y Rush Duel. | Completar Master Duel, Duel Links Speed, Duel Links Rush, GOAT y Time Wizard, además de Skills, desbloqueos y reglas históricas donde correspondan. Las otras modalidades oficiales requieren perfiles y alcance explícitos. |
| Identidades, listas y disponibilidad | Se conservan passcodes y cantidades físicas y se coordinan catálogo, datos y scripts. | Cerrar inventarios oficiales fechados por formato, región y plataforma, identidades dudosas y restricciones aplicables. Los indicadores técnicos de EDOPro no certifican un pool oficial. |
| Actualización | 37.8 tiene instalación y restauración HTTPS comprobadas. El nuevo productor publicó realmente una familia compatible con el core corregido. | Verificar la instalación de esa familia en el HTML final nuevo y ampliar las regresiones del productor. Cambiar core/SDK requiere otro HTML; actualizar Lua o textos no resuelve por sí solo la búsqueda estratégica. |
| Entrega y uso real | Hay HTML descargable, fuentes, avisos, hashes y pruebas mediante HTTP local en Chromium gestionado. | Cerrar regresiones y rendimiento del mismo archivo final, apertura directa y navegadores admitidos, pruebas físicas y de asistencia pendientes, empaquetado y publicación final. |

## Publicación automática nueva: hecho comprobado y límite

El [workflow real](https://github.com/socramgns/MODERN/actions/runs/53018931574)
terminó correctamente desde master `6cd60228c14e293a984b3753f18f2002bb91a9c8`,
con productor fijado a `7971a341ed65b099685ba14bc640902d24d9d7b1`.
Publicó la secuencia 1 en
`actualizaciones/analizador-yugioh-core-87abe734-0d0851137cf2`, commit
`6a87c4a411d4ca125519fffb1db965bc70597815`.

La [observación de publicación](universal-validation/native-feed-379-publication.json)
coteja seis descargas HTTPS, manifiesto y recursos completos, padre del commit y
los dos objetos de aplicación externos a `native-rules/`. El canal anterior
permanece en `ef9121a21682f1eb5defde0b2df47d1440072457`, secuencia 1010,
en este corte. Se observó una ejecución manual exitosa del canal nuevo y ninguna
programada; el cron configurado es `41 */6 * * *`. No se atribuyen a este canal
las once ejecuciones programadas observadas históricamente para el anterior.

La puntuación competitiva continúa **provisional** por decisión del usuario y el
importador de resultados está preparado. No son permisos pendientes para seguir.
EDOPro es la referencia técnica principal del motor; las fuentes oficiales
determinan disponibilidad y reglas aplicables. Ninguna de esas fuentes elige por
sí sola los cinco mejores combos del producto.

El orden inmediato es diagnosticar la regresión, completar las suites restantes,
construir el HTML final con el paquete de fuentes y la referencia compatibles,
verificarlo en navegador y entregar sus bytes identificados. Después siguen los
criterios universales funcionales abiertos de la tabla; aprobar una revisión no
los convierte en terminados.
