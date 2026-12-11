# Desarrollo y validación

Entrega **2026.12-stable.29**: [HTML único](https://github.com/socramgns/MODERN/raw/6b95cf8bf4374cc0b25eeaee2e35912678b6a92b/Analizador_YuGiOh.html?download=1). Fuente `6b95cf8bf4374cc0b25eeaee2e35912678b6a92b`; build `ab28d210fb9d890e34fc36260e226033f7da6e6001b61e1e44b20770b356d7b2`; SHA-256 `4642499043215b7d6d73976de0dbaebe1946e73777e1bac448ccc6bfb65a912d`; 9,351,893 bytes.

Traditional puede seguir la lista TCG activa mediante una vinculación explícita. Actualización, historial, rollback y recuperación del par son coherentes; una declaración Traditional independiente se conserva hasta elegir vincularla. La vinculación conserva cartas, zonas y el contexto declarado de la baraja.

La entrega supera **123/123 grupos** del [CI vinculado](https://github.com/socramgns/MODERN/actions/runs/48694056891), diagnóstico con Chromium/Firefox/WebKit y apertura local, dos reconstrucciones aisladas y descarga real verificada R28.3→R29. Los 71 grupos Node y la prueba Chromium local son suplementos; no representan equipos físicos ni uso real de lector de pantalla. El informe remoto completo no se descargó.

El avance aceptado sigue en **29/32 criterios (90,625% sin ponderar)**. **≈85% (80–90%)** es una estimación orientativa, sin medición de horas ni cobertura universal. Siguen abiertos C29 (fuentes, inventarios y reglas por formato), C30 (flujo con tecnología de asistencia real) y C31 (equipos físicos). La investigación retenida no es un pool completo. La puntuación competitiva continúa provisional por decisión del usuario.

El catálogo contiene 21.986 registros; el motor causal admite perfiles registrados TCG y no acredita cualquier efecto de cualquier baraja. Los datos pueden actualizarse con el HTML abierto, red y almacenamiento disponible. Las versiones del programa se guardan y abren como otro HTML verificado; descargar cartas no implementa automáticamente sus efectos.

Compilar: `python3 tools/build.py`. Verificar: `python3 tests/run_all.py --no-build`. El runner conserva los 117 comandos R28.3 y añade cuatro grupos R29; los controles de sintaxis y bytes completan los 123. No modificar los workflows ni el control nativo offline para ocultar un fallo.

El HTML de uso normal no necesita los módulos ni documentos auxiliares. Ver el [expediente de investigación](INVESTIGACION_FORMATOS_R29.md) y el [protocolo manual](PRUEBAS_MANUALES_ACCESIBILIDAD_DISPOSITIVOS_R23.md).
