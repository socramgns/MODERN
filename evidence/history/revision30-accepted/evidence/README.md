# Evidencia de la entrega

Entrega **2026.12-stable.30**: [HTML único](https://github.com/socramgns/MODERN/raw/650eb538f0143ef8cab420693d02f045ba3e9db3/Analizador_YuGiOh.html?download=1). Fuente `650eb538f0143ef8cab420693d02f045ba3e9db3`; build `1de3672353e3256c2f5c1834e087554d035362079eefb23f32047c16a74dd178`; SHA-256 `053ed8b8e6df027a93acbdec32dffe5cd622d0f6e6e9a701d88d2891854014a2`; 9.356.675 bytes.

El editor admite Skills en el Side de Speed Duel y conserva la Skill activa por separado. Cambiar cantidades mantiene la evidencia de la identidad y su posición. Los refrescos conservan borradores y foco; el teclado permite abrir detalles y añadir copias sin duplicar activaciones ni desplazar la página con Espacio. Se corrige el buscador de la base de cartas.

El [CI del commit exacto](https://github.com/socramgns/MODERN/actions/runs/48735796738) supera **125/125 grupos**, con los controles nativos y los tres motores requeridos por el flujo Traditional. Los dos grupos nuevos conservan los 121 comandos anteriores. El [diagnóstico de R30](https://github.com/socramgns/MODERN/actions/runs/48739354555) supera 14 comprobaciones en cada motor y verifica su apertura local en Chromium, Firefox y WebKit. También se verificaron 24 controles locales del editor, 16 del catálogo, una reconstrucción aislada idéntica, los bytes HTTPS publicados y la descarga real R29→R30 con ocho controles. El informe remoto completo no se descargó; los controles locales usaron Chromium virtual, sin lector real ni dispositivo físico.

Siguen verificados **29/32 criterios (90,625% sin ponderar)**. C29 (inventarios, fuentes y reglas por formato), C30 (tecnología de asistencia real) y C31 (equipos físicos) permanecen abiertos. Ese cociente mide la lista operativa declarada; no cuantifica tiempo, esfuerzo ni cobertura universal de Yu-Gi-Oh. La puntuación competitiva permanece **provisional**, con el importador de resultados reales preparado.

La prueba con proveedores reales actualizó el catálogo a 22.025 registros técnicos en una sesión aislada y refrescó TCG, OCG y GOAT. La baraja y el catálogo actualizado se recuperaron al recargar. Este suplemento conserva sus fuentes, fecha y límites; no acredita disponibilidad oficial universal.

El catálogo incorporado mantiene 21.986 registros técnicos y el motor causal cubre parcialmente seis familias TCG. Los datos se comprueban con el HTML abierto, red y almacenamiento disponibles. Una versión nueva del programa se descarga como otro HTML verificado que se guarda y abre; actualizar textos de cartas no implementa nuevos efectos.

[Índice R30](revision30/index.json) · [Aceptación](release-acceptance.json) · [Criterios](project-criteria.json). Los siete documentos R29 se conservan con sus bytes originales en `history/revision29-accepted`; sus evidencias permanecen intactas. La preparación manual R30 contiene tres flujos y 21 tareas NOT_RUN. La batería exploratoria de desarrollo conserva su resultado fallido y no se cuenta como aceptación.
