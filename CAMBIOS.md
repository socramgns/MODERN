# R37 · 2026.12-stable.37

Mirrorjade: salida opcional tras cadena, respuestas y destrucción diferida; Albaz con prioridad y continuación de búsqueda con historial validado. Visual Alpha1285 y puntuación provisional conservados. [Detalle](docs/CAMBIOS_REVISION37.md).

# Cambios · revisión 36

Entrega **2026.12-stable.36**: [HTML único sin comprimir](https://github.com/socramgns/MODERN/raw/76b0a196f0463a87bf9f248947db6df8aadf5268/Analizador_YuGiOh.html?download=1). Fuente `76b0a196f0463a87bf9f248947db6df8aadf5268`; build `e130e64ca108f2389099cd67c25806439bc3111f79bdd663b10b1d2e2692e3ad`; SHA-256 `c6abfc04c2467d2e2dab8332d44a77977e022d8cdf0fbbf18fed531992cf281e`; 9,474,232 bytes.

La distribución visual vuelve a la referencia Alpha1285: se conservan sus posiciones y nueve botones principales de formato. Las herramientas añadidas y TCG Traditional se abren desde ⚙; Escape cierra las opciones y devuelve el foco y la posición. La escala T0–T3.5 mantiene una indicación visible de puntuación provisional. Las pruebas conservan también las limitaciones de la disposición original en pantallas estrechas.

Las reproducciones muestran sólo jugadas actuales verificadas por el motor, con pasos, pausa, campos finales, cartas físicas, Campo y zonas Extra. Los costes y la traza completa siguen disponibles. Cambiar mano, objetivo, política, semilla, muestra, formato o contexto elimina los videos anteriores. Las listas embebidas TCG/Traditional/OCG se siembran desde el catálogo inmutable al terminar el arranque; sus identidades no dependen del orden de hidratación de la interfaz. Las listas declaradas y guardadas conservan sus IDs. Una publicación fallida con la misma firma de datos conserva la mano y el escenario actuales e invalida los resultados y videos; un cambio real de datos borra el escenario y los resultados.

El [CI del commit exacto](https://github.com/socramgns/MODERN/actions/runs/49732282826) supera **138/138 grupos**: conserva los 134 comandos de R35, añade dos y mantiene sintaxis e integridad y los presupuestos anteriores. El [diagnóstico](https://github.com/socramgns/MODERN/actions/runs/49732318199) supera 14 controles en cada uno de Chromium, Firefox y WebKit, incluida la apertura del HTML local. La restauración visual y las interacciones tienen 67 comprobaciones del HTML y la siembra tiene nueve casos de modelo. Se verifican una compilación aislada, los bytes publicados y la descarga real R35→R36 con ocho controles. El informe remoto completo no se descargó.

La primera CI R36, fuente `f6c2c3b57a10399915cd59fda11e665c8edf1423` y ejecución `49635216018`, falló en seis grupos y se conserva como evidencia fallida. Cuatro fallos se reprodujeron por selección de paneles anidados o herramientas cerradas; el flujo de archivo local también necesitaba abrir las opciones. La comparación visual usa ahora el original en el mismo navegador y viewport, conservando la tolerancia de un píxel. El fallo visual remoto inicial no tuvo diagnóstico específico: no se atribuye una causa de fuentes demostrada. Las comprobaciones anteriores y sus reintentos mantienen sus identidades originales.

La segunda CI R36, fuente `be2d3ccb83a429572d43552c55982cf6043bbd7a` y ejecución `49689629995`, fue cancelada antes de que el publicador ejecutara pasos, tras reproducirse localmente la pérdida de mano y escenario en una publicación fallida con la misma firma de datos. Su diagnóstico `49689673408` falló en WebKit; el seguimiento `49690924957` pasó 14 controles en cada motor con el mismo HTML histórico. Estos resultados permanecen separados y no establecen por sí solos la causa remota exacta. La nueva fuente corrige el estado de la publicación fallida y añade comprobaciones aditivas de conservación e invalidación, manteniendo las anteriores.

La descarga se comprueba desde el HTML R35 con sus listas existentes TCG, Traditional y OCG guardadas por su API pública: se conserva el estado de las diez políticas, incluidas las listas ausentes, además de la baraja y el catálogo tras descargar y recargar. La comparación mantiene los valores nulos sin filtrarlos ni fabricar listas. El R36 descargado se guarda y comprueba, sin ejecutarse dentro del R35. El arranque R36 sin listas preinstaladas y su recarga se prueban por separado. El defecto histórico de R33/R35 y sus intentos fallidos no se borran ni se atribuyen retroactivamente a esta corrección.

Siguen verificados **29 de 32 criterios** de un alcance registrado. Este cociente no mide porcentaje global, tiempo, esfuerzo ni cobertura de todas las cartas. C29 requiere inventarios oficiales fechados, mapas CID/passcode/impresión y región/plataforma, Skills, desbloqueos, Legend y contextos históricos. C30 necesita uso real de tecnología de asistencia y C31 equipos físicos identificados; sus tres flujos, 27 tareas CSV y 16 indicaciones siguen NOT_RUN. La puntuación competitiva sigue **provisional**, según la decisión del usuario, con importador de resultados reales preparado.

El HTML incorpora 21.986 registros técnicos; la comprobación con proveedores reales observó 22,025 y refrescó catálogo, TCG, OCG y GOAT, conservando datos y baraja tras recargar. Traditional se deriva de TCG. La cobertura causal continúa en seis familias TCG parciales, 57 IDs explícitos, 126 asociaciones carta/acción, 53 adaptadores de prioridad y 35 ejemplos. Spark, Spirit, Blackout, Droll, sus costes, límites, búsqueda y replay se conservan. El disparo de salida de Mirrorjade admite declinación explícita; su activación posterior sigue pendiente. Los dossiers guardan evidencia declarada y dudas, sin autenticar fuentes ni instalar un pool oficial.

Persisten 98 identidades heredadas inciertas y tres registros con estadísticas desconocidas, con posible solapamiento. La búsqueda acotada no demuestra enumeración ni optimalidad global; actualizar textos no implementa efectos. Las actualizaciones requieren el HTML abierto, red y almacenamiento. Una actualización del programa descarga otro HTML verificado que el usuario guarda y abre; no instala silenciosamente el programa. La comprobación HTTP no certifica todos los orígenes file, equipos físicos ni lectores.

---

## Historial conservado

# Cambios · revisión 35

Entrega **2026.12-stable.35**: [HTML único](https://github.com/socramgns/MODERN/raw/993cc2bfb1d0cbf98589ddb6cc7575ff8e7a3de8/Analizador_YuGiOh.html?download=1). Fuente `993cc2bfb1d0cbf98589ddb6cc7575ff8e7a3de8`; build `90c69597d320c28436434d8d8d58385c2eb28fd05cecc13b87dd80a95ef49961`; SHA-256 `284dbe376e6997a5bd780b73af5e08775a19db78b0ad626bd6586c4852d1ab5b`; 9,455,797 bytes.

La acción seleccionada muestra su descripción completa en un bloque multilínea antes de ejecutar. Al cambiar de opción, filtrar, deshacer o importar se actualiza esa vista, conservando los objetivos y el contenido como texto. Esto permite distinguir las combinaciones de Blackout incluso cuando el selector nativo recorta sus etiquetas en una pantalla estrecha.

La revisión R34, fuente `94e339c506aef57dcd348642f6b9c22b43b42779`, superó [136 grupos de CI](https://github.com/socramgns/MODERN/actions/runs/49174211639), pero se retiró de la entrega por el defecto visual R34-VISUAL-01. Ese resultado sigue siendo evidencia histórica de sus propios bytes, sin convertirla en versión aceptada. R35 conserva R33 como última base aceptada y usa una revisión posterior porque R34 ya se publicó en el feed y sus bytes de versión no se sustituyen.

Blackout incorpora su activación normal con los modos de prioridad explícita y orden de disparos activados: se eligen un monstruo Wyrm propio boca arriba y dos cartas rivales. Al resolver se conserva la relación con cada permanencia física, sin exigir otra vez la raza o el controlador originales. Las elecciones de reemplazo de Chengying y Balelynx se pagan durante la misma resolución, sin abrir respuestas entre ellas; la destrucción restante ocurre en un único evento simultáneo. No tiene coste impreso añadido. El uso por nombre, jugador y turno se conserva por separado del efecto de Ficha al desterrarlo. Esta composición admite la declinación explícita del disparo de salida de Mirrorjade cuando corresponde; su activación posterior todavía no está implementada. Los perfiles y composiciones no revisados siguen excluidos. El ejemplo nuevo se añade a los 34 anteriores.

El mismo HTML permite importar, previsualizar, guardar, exportar y recuperar dossiers estructurados de fuentes por formato. Conservan CIDs, candidatos de passcode, impresión, fechas, región/plataforma e incertidumbre. Su autoridad sigue siendo declaración del usuario: verificar el hash comprueba integridad, sin autenticar la procedencia ni convertir el dossier en pool legal. La baraja y el contexto activo no se cambian al gestionar esas fuentes.

El [CI del commit exacto](https://github.com/socramgns/MODERN/actions/runs/49208654362) supera **136/136 grupos**, conservando los 130 comandos R33 y añadiendo cuatro con los presupuestos individuales y el paso de 85 minutos. El [diagnóstico R35](https://github.com/socramgns/MODERN/actions/runs/49208764024) supera 14 controles por motor y abre el archivo local en Chromium, Firefox y WebKit. Blackout tiene 29 casos Node, 24 trazas reproducidas y 27 controles del HTML; los dossiers tienen 29 casos Node y 28 controles del HTML. Las pruebas de datos de dossiers no se cuentan como replay causal. Node se vincula a fuentes realmente cargadas y no acredita el HTML; las comprobaciones de navegador usan sus bytes exactos. Se verifican compilación aislada, publicación y descarga real R33→R35 con ocho controles. El informe remoto completo no se descargó.

La conservación tras descargar y recargar se verifica con las listas completas TCG, Traditional y OCG existentes guardadas mediante la API pública antes de capturar el estado; se comparan las diez identidades sin eliminar IDs. Dos intentos anteriores detectaron en R33 una carrera al sembrar listas embebidas sin guardar: algunos IDs cambian aunque nombres, límites y baraja permanezcan iguales. Un control sin comprobar ni descargar el programa reproduce el problema. Los intentos fallidos y el control se conservan en `evidence/revision35/local/program-download-diagnostics`. Esta limitación heredada de arranque sigue pendiente; R35 no atribuye su corrección a la descarga.

Siguen verificados **29/32 criterios (90,625% sin ponderar)**. C29 requiere inventarios, fuentes y reglas por formato; C30, tecnología de asistencia real; C31, equipos físicos. Este cociente no mide esfuerzo, tiempo ni cobertura universal. El 85% histórico no se ha recalculado en R35. La puntuación competitiva permanece **provisional**, con importador de resultados reales preparado. Se vuelven a comprobar sin red los documentos y el ledger de cinco CIDs de Speed capturados anteriormente; se conserva su fecha original. Los códigos SBTK-ENSP1…5 no resuelven por sí solos passcodes ni región y no se instala un pool oficial.

La comprobación con proveedores reales observó 22,025 registros técnicos y refrescó TCG, OCG y GOAT; catálogo y baraja se recuperaron tras recargar. Traditional se deriva de TCG. El HTML incorpora 21.986 registros técnicos, seis familias TCG parciales, 57 IDs explícitos, 126 asociaciones carta/acción, 53 adaptadores de prioridad y 35 ejemplos. Actualizar textos no implementa efectos. Las actualizaciones requieren HTML abierto, red y almacenamiento; una actualización del programa descarga otro HTML verificado que el usuario guarda y abre.

[Detalle de cambios](docs/CAMBIOS_REVISION35.md).

---

## Historial conservado

# Cambios · revisión 33

Entrega **2026.12-stable.33**: [HTML único](https://github.com/socramgns/MODERN/raw/dff8b25252b15af4f9ef18aa83c700e856353e88/Analizador_YuGiOh.html?download=1). Fuente `dff8b25252b15af4f9ef18aa83c700e856353e88`; build `ee9bba8b4fed1bf0eb788f2250d0683b7be018645a1ffba8e33922e32704a1b5`; SHA-256 `e6424e57c80d5bbc707ccfd73d44ad444017b88451a39f4ea42a41bbbf52f553`; 9,391,285 bytes.

Droll puede activarse desde la mano como efecto rápido de monstruo de velocidad 2, después de terminar una cadena registrada que realmente añadió del Main Deck a la mano del adversario. Su copia física se envía al Cementerio al pagar el coste; el bloqueo bilateral dura el resto del turno y se aplica al resolver. No se inventa un límite por nombre. Un pase, SEGOC y la construcción de la cadena siguiente conservan la oportunidad; sellarla o pasar dos veces sin eslabones la consume. Draw Phase, Damage Step, recuperaciones del Cementerio y retornos desde campo/Extra no abren esa ventana. El ejemplo Droll se incorpora al mismo HTML conservando los 33 ejemplos anteriores.

Mechaba puede negar la activación, pero no destierra desde la antigua mano una copia de Droll que ya fue al Cementerio por coste. Spirit no interpreta ese coste como activación en el Cementerio y Ash no admite el efecto. Se corrige la procedencia del disparo de Mo Ye para su Invocación Normal y la resurrección concreta de Monster Reborn desde el Cementerio; no se implementan Invocaciones por Volteo de Mo Ye ni todo procedimiento de Invocación Especial. Aleister conserva su comportamiento Normal/Volteo. El modo atómico anterior, los costes, deshacer, importación, búsqueda acotada y replay conservan sus pruebas.

El [CI del commit exacto](https://github.com/socramgns/MODERN/actions/runs/49075463573) supera **132/132 grupos**: conserva los 128 comandos R32 y añade dos, con los presupuestos individuales y el paso de 85 minutos. El [diagnóstico R33](https://github.com/socramgns/MODERN/actions/runs/49075550199) supera 14 controles por motor y abre el archivo local en Chromium, Firefox y WebKit. Las pruebas focales tienen 27 casos Node, 29 trazas reproducidas y 18 controles del HTML en Chromium virtual. Las sondas QA se excluyen de historias causales y Node se vincula a fuentes, sin atribuirle una prueba del HTML. Se verifican compilación aislada idéntica, bytes publicados y descarga real R32→R33 con ocho controles. El informe remoto completo no se descargó.

Siguen verificados **29/32 criterios (90,625% sin ponderar)**. C29 (inventarios, fuentes y reglas por formato), C30 (tecnología de asistencia real) y C31 (equipos físicos) continúan abiertos. El cociente no mide tiempo, esfuerzo ni cobertura universal; el 85% histórico no se ha recalculado en R33. La puntuación competitiva permanece **provisional**, con importador de resultados reales preparado.

La comprobación con proveedores reales observó 22,025 registros técnicos y refrescó TCG, OCG y GOAT; catálogo y baraja se recuperaron tras recargar. Traditional se deriva de TCG. El HTML incorpora 21.986 registros técnicos. El motor mantiene seis familias TCG parciales, 57 IDs explícitos, 125 asociaciones carta/acción, 52 adaptadores de prioridad y 34 ejemplos. Actualizar textos no implementa efectos. El programa y sus datos se actualizan mientras el HTML está abierto, con red y almacenamiento; la nueva versión se descarga y abre como otro HTML verificado. Las investigaciones históricas R32 no cierran C29. La destrucción normal de Blackout y otras composiciones siguen pendientes.

[Detalle de cambios](docs/CAMBIOS_REVISION33.md).

---

## Historial conservado

# Cambios · revisión 32

Entrega **2026.12-stable.32**: [HTML único](https://github.com/socramgns/MODERN/raw/892914674a2338fa3647c3ad6796c47bb782c8ae/Analizador_YuGiOh.html?download=1). Fuente `892914674a2338fa3647c3ad6796c47bb782c8ae`; build `fcf7f792d6a3bbdcb70e7c39c0200eee7caf19b518079fcef13ee8bf90d3d134`; SHA-256 `17d12c1cb2c4f6a706f77cd8a832e5f227d57c6898264f19217234e9cbcf3c09`; 9,377,373 bytes.

Blackout incorpora su disparo opcional al ser desterrada boca arriba para crear una Ficha Swordsoul. Chixiao puede elegir esa copia al resolver; añadirla a la mano conserva el comportamiento anterior. Se mantienen costes físicos, propietario, uso independiente de ese efecto por nombre y jugador, orden con Chengying y reproducción. El efecto en el destierro es un efecto de Trampa de velocidad 1, con zona y posición de la Ficha elegidas al resolver en prioridad explícita. La restricción del Extra afecta al jugador que la invocó mientras permanezca en una Zona de Monstruos. Se corrige también la comprobación de esa restricción en procedimientos heredados. El ejemplo Blackout queda incorporado en el mismo HTML.

La activación normal de Blackout que destruye cartas sigue pendiente. Damage Step queda fuera de este nuevo perfil por alcance de implementación; eso no se presenta como una prohibición impresa de la carta. Las referencias técnicas guardadas se comprueban por hash, sin certificar rulings oficiales ni autenticar de nuevo su origen.

El [CI del commit exacto](https://github.com/socramgns/MODERN/actions/runs/49048099989) supera **130/130 grupos**: conserva los 126 comandos R31 y añade dos. Mantiene los presupuestos individuales, el paso de 85 minutos y los controles nativos. El [diagnóstico R32](https://github.com/socramgns/MODERN/actions/runs/49048227572) supera 14 comprobaciones por motor y abre el archivo local en Chromium, Firefox y WebKit. Las pruebas focales tienen 33 casos Node, 30 trazas reproducidas y 19 controles del HTML en Chromium virtual. Las sondas QA y el cambio temporal del perfil de Ficha en el test no se cuentan como historias causales. Se verifican compilación aislada idéntica, bytes publicados y descarga real R31→R32 con ocho controles. El informe remoto completo no se descargó.

Siguen verificados **29/32 criterios (90,625% sin ponderar)**. C29 (inventarios, fuentes y reglas por formato), C30 (tecnología de asistencia real) y C31 (equipos físicos) continúan abiertos. Ese cociente no mide tiempo, esfuerzo ni cobertura universal. El 85% histórico no se ha recalculado en R32. La puntuación competitiva permanece **provisional**, con el importador de resultados reales preparado.

La comprobación con proveedores reales observó 22,025 registros técnicos y refrescó TCG, OCG y GOAT en una sesión aislada; catálogo y baraja se recuperaron tras recargar. El HTML incorpora 21.986 registros técnicos. El motor mantiene seis familias TCG parciales, ahora con 57 IDs explícitos, 125 asociaciones carta/acción y 33 ejemplos. Actualizar los textos no implementa automáticamente efectos. Los datos requieren HTML abierto, red y almacenamiento; una versión del programa se guarda y abre como otro HTML verificado.

[Detalle de cambios](docs/CAMBIOS_REVISION32.md).

---

## Historial conservado

# Cambios · revisión 31

Entrega **2026.12-stable.31**: [HTML único](https://github.com/socramgns/MODERN/raw/f1fb5553ec107223edbaa4b2cfe45d864e5b15a9/Analizador_YuGiOh.html?download=1). Fuente `f1fb5553ec107223edbaa4b2cfe45d864e5b15a9`; build `660ce7fe77dca169889723e1c9a0ff646f6c0720c9fcaa4f206cceed60c49ffc`; SHA-256 `86a1b5f58a2b4ead0a2c60f96e4cd8bd9ec08a7d378060fdccaa5b1a33c27f65`; 9,361,544 bytes.

Chixiao permite añadir a mano o desterrar boca arriba desde el Deck tras su Invocación por Sincronía. El destierro nuevo se limita a Mo Ye y Longyuan; las opciones anteriores de mano se conservan. En prioridad explícita, carta y destino se eligen al resolver. Se conserva el límite compartido con la negación, incluso si se niega la activación o el efecto. Las trazas mantienen la copia física, los costes aplicables, deshacer, búsqueda acotada y replay; el destierro por sí solo no inventa una ventana de Droll. El editor permite eliminar con cantidad cero una carta no Skill importada en Skills, conservando las demás zonas y el contexto.

El [CI del commit exacto](https://github.com/socramgns/MODERN/actions/runs/48984609586) supera **128/128 grupos**. Conserva los 123 comandos R30 con argumentos y orden y añade tres. El paso completo dispone de 85 minutos en vez de 70: R30 consumió unos 67 minutos y se añaden grupos y ramas de búsqueda. No cambian los límites de cada prueba, las aserciones ni los controles nativos. El [diagnóstico R31](https://github.com/socramgns/MODERN/actions/runs/48984672252) supera 14 comprobaciones por motor y abre el archivo local en Chromium, Firefox y WebKit. Las pruebas focales suman 23 casos Node con 19 trazas reejecutadas, 14 controles del editor y 17 de Chixiao en Chromium virtual. Se verificaron reconstrucción aislada idéntica, bytes HTTPS publicados y descarga real R30→R31 con ocho controles. El informe remoto completo no se descargó; no se usaron lector real ni dispositivo físico.

Siguen verificados **29/32 criterios (90,625% sin ponderar)**. C29 (inventarios, fuentes y reglas por formato), C30 (tecnología de asistencia real) y C31 (equipos físicos) permanecen abiertos. Ese cociente mide la lista operativa declarada; no cuantifica tiempo, esfuerzo ni cobertura universal de Yu-Gi-Oh. La puntuación competitiva permanece **provisional**, con el importador de resultados reales preparado.

La prueba con proveedores reales actualizó el catálogo a 22,025 registros técnicos en una sesión aislada y refrescó TCG, OCG y GOAT. La baraja y el catálogo actualizado se recuperaron al recargar. Este suplemento conserva sus fuentes, fecha y límites; no acredita disponibilidad oficial universal.

El catálogo incorporado mantiene 21.986 registros técnicos y el motor causal cubre parcialmente seis familias TCG. Los datos se comprueban con el HTML abierto, red y almacenamiento disponibles. Una versión nueva del programa se descarga como otro HTML verificado que se guarda y abre; actualizar textos de cartas no implementa nuevos efectos.

[Detalle de correcciones](docs/CAMBIOS_REVISION31.md).

---

## Historial conservado

# Cambios · revisión 30

Entrega **2026.12-stable.30**: [HTML único](https://github.com/socramgns/MODERN/raw/650eb538f0143ef8cab420693d02f045ba3e9db3/Analizador_YuGiOh.html?download=1). Fuente `650eb538f0143ef8cab420693d02f045ba3e9db3`; build `1de3672353e3256c2f5c1834e087554d035362079eefb23f32047c16a74dd178`; SHA-256 `053ed8b8e6df027a93acbdec32dffe5cd622d0f6e6e9a701d88d2891854014a2`; 9.356.675 bytes.

El editor admite Skills en el Side de Speed Duel y conserva la Skill activa por separado. Cambiar cantidades mantiene la evidencia de la identidad y su posición. Los refrescos conservan borradores y foco; el teclado permite abrir detalles y añadir copias sin duplicar activaciones ni desplazar la página con Espacio. Se corrige el buscador de la base de cartas.

El [CI del commit exacto](https://github.com/socramgns/MODERN/actions/runs/48735796738) supera **125/125 grupos**, con los controles nativos y los tres motores requeridos por el flujo Traditional. Los dos grupos nuevos conservan los 121 comandos anteriores. El [diagnóstico de R30](https://github.com/socramgns/MODERN/actions/runs/48739354555) supera 14 comprobaciones en cada motor y verifica su apertura local en Chromium, Firefox y WebKit. También se verificaron 24 controles locales del editor, 16 del catálogo, una reconstrucción aislada idéntica, los bytes HTTPS publicados y la descarga real R29→R30 con ocho controles. El informe remoto completo no se descargó; los controles locales usaron Chromium virtual, sin lector real ni dispositivo físico.

Siguen verificados **29/32 criterios (90,625% sin ponderar)**. C29 (inventarios, fuentes y reglas por formato), C30 (tecnología de asistencia real) y C31 (equipos físicos) permanecen abiertos. Ese cociente mide la lista operativa declarada; no cuantifica tiempo, esfuerzo ni cobertura universal de Yu-Gi-Oh. La puntuación competitiva permanece **provisional**, con el importador de resultados reales preparado.

La prueba con proveedores reales actualizó el catálogo a 22.025 registros técnicos en una sesión aislada y refrescó TCG, OCG y GOAT. La baraja y el catálogo actualizado se recuperaron al recargar. Este suplemento conserva sus fuentes, fecha y límites; no acredita disponibilidad oficial universal.

El catálogo incorporado mantiene 21.986 registros técnicos y el motor causal cubre parcialmente seis familias TCG. Los datos se comprueban con el HTML abierto, red y almacenamiento disponibles. Una versión nueva del programa se descarga como otro HTML verificado que se guarda y abre; actualizar textos de cartas no implementa nuevos efectos.

[Detalle de correcciones](docs/CAMBIOS_REVISION30.md).

---

## Historial conservado

# Cambios · revisión 22

La revisión 22 queda aceptada por la ejecución remota del commit `86b8f848635d1ac392625b6d9c1a6bb5674e5b04`: el [workflow de GitHub Actions](https://github.com/socramgns/MODERN/actions/runs/43558962065) completó los diez pasos obligatorios, incluida la batería de **79 grupos**, las instalaciones de Chromium, Firefox y WebKit y la puerta estricta entre motores. El recuento se contrasta con el runner versionado; no se descargaron los informes remotos individuales. Las fuentes incluyen **124 archivos JavaScript** y se conservan **22 ejemplos**. Build `afe53b8932901869aae05b80e3605ca6cb18625ec7984e41484ce71bf212fa94`; SHA-256 `7ec0ed4d6bee8ef655445bc7831aa6f5ad9fd6db332722212abbc43d316c1b04`; tamaño **7.192.465 bytes**. La descarga del candidato se comprobó por HTTP 200 y coincidencia exacta de bytes.

- Invocación por Volteo de los perfiles revisados, con misma copia física y sin consumir la Invocación Normal ni acreditar una Invocación Especial previa.
- FLIP obligatorio de Magician of Faith: objetivo propio al activar, comprobación al resolver, recuperación mostrada y ausencia real de objetivos sin omitir el efecto. Sin coste ni límite por turno.
- Resolución registrada tras cálculo de daño: prevención primero, Mechaba/Roar con costes y usos conservados y envío pendiente sin duplicarlo.
- Ejemplo `faith-flip`, búsqueda y objetivos que exigen resolver el pendiente, informes reanudables y cobertura parcial de acciones. Se conservan los 21 ejemplos anteriores.
- Registro Mechaba de mano/Cementerio preservado en 15 perfiles, contrato separado de Faith e inspectores seguros con estado vacío.

La batería local completa conserva su resultado original **76/79, `pass:false`**. Dos grupos no pudieron completarse por Firefox y WebKit ausentes. El tercero contenía expectativas del inventario de acciones anteriores al Volteo; tras actualizarlas para exigir las acciones previas y el perfil Flip, su ejecución focal aprobó **39/39** sobre los mismos bytes. Ese seguimiento no convierte la batería original en un resultado 77/79 ni en éxito local completo. El informe íntegro y el seguimiento se conservan en `evidence/local-validation/`. La navegación `file://` de Chromium quedó bloqueada por la política del navegador; las pruebas con bytes entregados sin conexión no se presentan como navegación de archivo verificada en Chromium. El grupo de entrega por archivo mediante Firefox forma parte de la batería remota aprobada. No se elude la política del navegador.

La verificación focal aprobó **63/63 casos Node**, con **14 testigos reproducidos**, y **30/30 comprobaciones del HTML en Chromium**. Las seis suites correctivas sumaron **240 casos**, incluidos los 63 del perfil Flip; son resultados que se solapan y no se suman como pruebas distintas. La auditoría técnica independiente aprobó **9/9** casos; sus microestados diagnósticos no acreditan historiales de juego. Estas comprobaciones complementan la aceptación remota del candidato exacto.

RESUMEN_CRITERIOS_R22: 20 de 32 criterios verificados (62,5 % del listado), 12 pendientes. Sólo C21 se incorpora al cierre en esta revisión, para los perfiles de Volteo declarados. Este porcentaje cuenta criterios del alcance operativo sin ponderar; no mide esfuerzo, tiempo ni todas las reglas de Yu-Gi-Oh.

La prioridad general, SEGOC, Damage Step completo, otros perfiles FLIP, Xyz y Péndulo siguen pendientes. C30 y C31 no se cierran mediante pruebas automatizadas o emulación.

La puntuación competitiva permanece estructural y provisional por decisión del usuario. El importador de resultados reales está preparado; los escenarios diagnósticos no son resultados de torneos y C32 no acredita una calibración competitiva.

---

## Revisión 21 · historial conservado

La revisión 21 queda aceptada por la ejecución remota del commit `c3c2ebeb9aaaf7df57481fdefadabf93292d66b3`: el [workflow de GitHub Actions](https://github.com/socramgns/MODERN/actions/runs/42440271007) completó los diez pasos obligatorios, incluida la batería de **77 grupos** y la comprobación estricta entre Chromium, Firefox y WebKit. El recuento se contrasta con el runner versionado; no se descargaron los informes remotos individuales. Las fuentes incluyen **123 archivos JavaScript** y se conservan **21 ejemplos**. Build `8e2f493167e60a1752237885db37d72063514109118aa937707e93c9819c4908`; SHA-256 `3838c78ea58ec52af9019fbc5ad2f132db26b6022eb3d9c1ff939543d8894531`; tamaño **7.165.831 bytes**. La recuperación actual reprodujo el HTML y aprobó **86 casos Node**, **29 casos de escenarios** y **39 comprobaciones GUI**. El informe completo local R21 no se recuperó al reemplazarse el ejecutor: se registra como no disponible, sin atribuirle resultados. La evidencia R20 original permanece íntegra en `evidence/history/revision20`. Las 30 comprobaciones previas de teclado/foco y la auditoría previa siguen vinculadas a los mismos bytes; no se presentan como ejecuciones nuevas. La puntuación continúa provisional; C30 y C31 siguen pendientes.

- Presupuesto físico de dos ataques para Hayabusa Knight y Cyber Twin Dragon; el resto conserva un ataque.
- Gasto por declaración, negación sin reembolso, nueva estancia y turno; se conserva el bloqueo de posición después de atacar.
- Normal de Hayabusa para ambos jugadores en las Main Phases y un ejemplo causal nuevo, sin ampliar Fusión ni Reborn.
- Veintiún ejemplos incluidos; búsqueda, reproducción, informes y deshacer conservan el presupuesto.
- Mejoras de teclado, foco, etiquetas y ventanas; la accesibilidad completa sigue pendiente.
- Auditoría reproducible de cinco fuentes técnicas y de los datos desconocidos, sin sustituir identidades.

La revisión 21 registra el segundo ataque de Hayabusa Knight y Cyber Twin Dragon durante cada Battle Phase. Cada declaración consume un ataque de la copia física, incluso si una protección evita la destrucción. Negar sus efectos reduce el límite a uno sin devolver ataques gastados; retirar la copia del campo y volver a invocarla comienza una estancia nueva. El registro usado para impedir cambios manuales de posición se conserva por separado.

Los dos perfiles permiten un segundo ataque contra el mismo monstruo superviviente, otro objetivo legal o directamente si el campo rival está vacío. No conceden un tercer ataque. Otros efectos de ataques adicionales, ataques limitados a monstruos, prioridad general, SEGOC completo, Damage Step completo, Flip, Xyz y Péndulo continúan fuera de este paquete. No se añade un procedimiento de Fusión de Cyber Twin ni se acredita una historia previa por declararlo en el campo inicial.

La puntuación competitiva permanece estructural y provisional por decisión del usuario. El importador de resultados reales está preparado; los escenarios diagnósticos no son resultados de torneos.

La revisión 20 conserva su [HTML publicado y verificado](https://github.com/socramgns/MODERN/raw/71b244b7594b5bae1f5042d1248bcf5fa4a50a64/Analizador_YuGiOh.html?download=1), SHA-256 `1bcd4ee98c2d8b694c7fd31b8c948fd4387ae94c0a944171f9dc1385aa8d9ac0`, y su [aceptación remota de 73 grupos](https://github.com/socramgns/MODERN/actions/runs/42337909290). Su resultado local original sigue en 71/73 con `pass:false` por Firefox y WebKit ausentes; no se convierte ese resultado en éxito.

El [historial detallado anterior](https://github.com/socramgns/MODERN/blob/71b244b7594b5bae1f5042d1248bcf5fa4a50a64/CAMBIOS.md) se conserva en la revisión 20; esta revisión mantiene sus funciones y añade el alcance indicado arriba.
