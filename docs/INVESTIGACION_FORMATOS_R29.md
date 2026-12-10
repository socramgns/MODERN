# Fuentes auxiliares para formatos · investigación R29

La investigación capturada el **6 de diciembre de 2026** aporta documentos públicos conservados y testigos reproducibles para continuar C29. No certifica listas actuales ni pools completos y no cierra criterios. La fecha de incorporación al repositorio no renueva las capturas. El [paquete de investigación](../evidence/revision29/research/README.md) no contiene cambios en datos operativos ni instala listas en la aplicación.

## Capturas y procedencia

El grupo principal registra **13 intentos: seis HTTP 200, seis fallos del túnel proxy con 403 y un HTTP 404**. Las seis respuestas útiles como documentos son el índice inglés de Neuron, la página de productos Speed Duel, Battle City Finals, la página de juego organizado, la búsqueda oficial y una lista de cartas de Battle City Finals. La búsqueda respondió con la página general del sitio: su anuncio de restricciones TCG del 21 de septiembre de 2026 no constituye una lista Speed Duel.

Se conservan además una segunda captura del mismo índice inglés y la lista de Dark Beginning 2, ambas históricas, junto con un recibo del intento fallido de la lista de marzo de 2005. Son **ocho cuerpos HTML** en total. No se suman las dos capturas del índice como dos fuentes independientes. Los recibos indican URL, fecha o tiempo realmente disponible, estado, tamaño y SHA-256; omiten cabeceras crudas, cookies y credenciales. El [manifiesto](../evidence/revision29/research/manifest.json) enumera todos los archivos salvo él mismo.

Las páginas de Rush, Duel Links y Master Duel no pudieron recuperarse por el túnel proxy. Tampoco se recuperaron las dos variantes del addendum Speed Duel ni la guía PDF; la página antigua de reglas básicas devolvió 404. Esos fallos se conservan únicamente como recibos y no sustituyen los documentos.

## Speed Duel: productos y una lista acotada

El [testigo de productos](../evidence/revision29/research/witnesses/speed-products.json) reproduce **25 filas y 25 PIDs únicos** de la categoría Speed Duel dentro de la vista cronológica inglesa de Neuron. La captura contiene productos con fechas entre el 25 de enero de 2019 y el 13 de diciembre de 2024. Esta exhaustividad se limita a las filas de esa categoría y esos bytes; no acredita un inventario mundial completo o vigente.

Sólo se conserva la lista de uno de esos productos: **Battle City Finals, PID `2000001416000`**, con **198 nombres y 198 CIDs únicos**, coincidentes con el total declarado por la página. El [testigo de cartas](../evidence/revision29/research/witnesses/speed-battle-city-finals-roster.json) conserva nombre, CID y ruta pública de detalle. Faltan las listas de los otros 24 productos observados y una revisión de cobertura que detecte productos o promociones no representados por este índice. No se deriva un mapa CID/passcode.

La página comercial indica **200 cartas comunes y 20 Skill Cards por caja**, exige el símbolo Speed Duel y limita las Skills a este formato; también declara lanzamiento en Norteamérica y Latinoamérica. Son afirmaciones conservadas en un [testigo separado](../evidence/revision29/research/witnesses/speed-product-facts.json). Las copias físicas y los CIDs únicos no son magnitudes equivalentes. La lista de 198 cartas TCG no demuestra por sí sola el inventario, restricciones ni comportamiento completo de las Skills. Falta contrastar reglas, eventos, fechas efectivas, disponibilidad regional e identidades antes de proponer datos operativos.

## Productos históricos: cronología con fechas pendientes

El [testigo cronológico](../evidence/revision29/research/witnesses/historical-products.json) reproduce **938 filas y 938 PIDs únicos** del índice inglés. De ellas, **59** tienen fecha entre el 1 de enero de 2002 y el 1 de abril de 2005, y **ocho** después del 1 de abril hasta el 1 de agosto de 2005. Estas ventanas son ayudas para investigar cortes temporales; no constituyen decisiones automáticas de disponibilidad o legalidad norteamericana.

Hay **46 filas con `1990/01/01`** cuyos títulos o categorías corresponden a 2005 o años posteriores. Se conservan como fechas sospechosas pendientes; no se incluyen en las 59 candidatas ni se interpretan como disponibilidad anterior a 2005. Las fechas del índice pueden reflejar una cronología del idioma o producto y necesitan contraste regional.

La captura de **Dark Beginning 2**, fechada por el índice el 27 de julio de 2005, contiene **250 CIDs y nombres únicos** ([testigo](../evidence/revision29/research/witnesses/dark-beginning-2-roster.json)). Esa fecha corresponde al producto, no a la primera disponibilidad de cada carta: una reedición exige buscar publicaciones anteriores. La consulta de la lista del 1 de marzo de 2005 conservó una redirección 302 al servidor de imágenes y un 403 al seguirla; no se recuperó PDF y el cuerpo guardado era vacío. Ningún archivo vacío se presenta como documento de restricciones.

## Verificación y alcance pendiente

El [verificador sin red](../evidence/revision29/research/verify_research.py) comprueba SHA-256 y tamaños de cada archivo, vuelve a extraer los productos y las dos listas de cartas con un analizador HTML distinto al de la extracción inicial y compara todos los registros, ventanas y conteos. También verifica que `currentListProven`, `officiallyCertifiedPool` y `completePool` sigan en `false` y que `criteriaClosed` permanezca vacío. Un resultado correcto acredita conservación y transcripción, no actualidad o certificación del contenido.

El siguiente trabajo de fuentes requiere completar y contrastar inventarios, regiones, fechas y reglas; revisar identidades sin inferir equivalencias por nombre; resolver las fechas sospechosas y recuperar documentos de restricciones con procedencia suficiente. Las mejoras de otros componentes de R29 se documentan por separado. **C29 sigue abierto**.

La preparación manual conservada fuera de este paquete sigue con **tres flujos y quince tareas `NOT_RUN`**, sin uso real de lector de pantalla ni dispositivo físico acreditado. No se incorpora como una prueba ejecutada. **C30 y C31 siguen abiertos** hasta operar, registrar y revisar los flujos sobre el build y SHA-256 que se prueben realmente. Este paquete no asigna una nueva puntuación global ni altera la aceptación previa de R28.3.
