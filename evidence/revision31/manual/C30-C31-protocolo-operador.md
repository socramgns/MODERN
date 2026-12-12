# C30 y C31: plantilla R31 sin ejecutar

Ninguna de las 23 tareas del registro CSV ni los tres flujos se ha ejecutado con lector real o equipo físico. HTML R31: build `660ce7fe77dca169889723e1c9a0ff646f6c0720c9fcaa4f206cceed60c49ffc`, SHA-256 `86a1b5f58a2b4ead0a2c60f96e4cd8bd9ec08a7d378060fdccaa5b1a33c27f65`, 9,361,544 bytes. Recalcular los bytes antes de operar.

El JSON agrupa las tareas del CSV en 12 indicaciones; ambos archivos conservan los tres flujos. Se añaden dos tareas NOT_RUN a la base: reparar una carta no Skill importada en Skills con cantidad cero; y operar la elección de Chixiao entre mano y destierro boca arriba, con deshacer y replay. Las comprobaciones automatizadas locales (14 del editor y 17 de Chixiao) no constituyen ejecución del operador. El destierro nuevo sólo contempla Mo Ye y Longyuan.

El protocolo histórico R30 siguiente conserva su alcance original. Sus hashes y tamaños corresponden a R30; para la plantilla R31 se usan exclusivamente los de este encabezado y del JSON adjunto. No eludir políticas administrativas de apertura local.

---

# C30 y C31: ejecución externa pendiente

Este paquete prepara la evaluación de R30; ninguna tarea manual se ha ejecutado. La inspección actual no encontró sesión gráfica, bus de sesión, lector de pantalla ni motor de voz, y no hay herramientas de control de escritorio disponibles en este chat. Los tres flujos permanecen NOT_RUN. Una comprobación DOM o de teclado automatizada no sustituye un lector real ni un equipo físico.

## Archivo que debe probarse

- Archivo: `/workspace/MODERN/Analizador_YuGiOh.html`.
- Build observado: `1de3672353e3256c2f5c1834e087554d035362079eefb23f32047c16a74dd178`.
- SHA-256 observado: `053ed8b8e6df027a93acbdec32dffe5cd622d0f6e6e9a701d88d2891854014a2`.
- Tamaño: 9.356.675 bytes.

Antes de ejecutar, el operador vuelve a calcular el hash del archivo exacto. Si cambia, crea un informe independiente para esos bytes y actualiza build, hash y tamaño. Los documentos auxiliares no modifican el HTML ni añaden archivos necesarios para su uso normal.

## Dos ámbitos que deben registrarse por separado

1. **C30, lector real:** usar una combinación disponible y anotar versiones reales del sistema, navegador y lector (por ejemplo, NVDA/Firefox en Windows, VoiceOver/Safari en macOS o iOS, TalkBack/Chrome en Android, u Orca/Firefox en Linux). Registrar la voz o salida del propio lector, no inferirla de ARIA, del DOM o de una captura de accesibilidad. Una sesión remota con lector real podría aportar C30 si se opera y registra de verdad; no acredita C31.
2. **C31, equipo físico:** ejecutar en un equipo físico identificado por modelo genérico o alias, sistema y navegador. `physicalDeviceConfirmed: true` sólo después de uso real, sin emulación. Cada combinación y archivo tiene su propio informe. La cobertura del equipo de escritorio y del teléfono se revisa separadamente; ningún número de plataformas garantiza por sí solo el cierre.

La plantilla `C30-C31-NOT_RUN.json` conserva `performedByReporter: false`, tecnología `NONE` y `actualUse: false`. El operador los cambia únicamente después de ejecutar. La fecha es la de la ejecución y lleva zona horaria. No se necesita nombre, correo ni datos personales.

## Apertura local y por HTTP

En el equipo físico, probar primero la apertura local del HTML descargado y registrar cualquier bloqueo del navegador o selector. No desactivar políticas administrativas para abrir archivos.

El Chrome administrado de la nube bloqueó antes la apertura `file://`; no repetir esa vía ni eludir la política. Una futura sesión gráfica con lector real puede probar la aplicación por HTTP, conservando explícitamente que no acredita apertura local. Para servir únicamente los archivos elegidos desde un directorio de ensayo:

```sh
python3 -m http.server 8765 --bind 0.0.0.0 --directory /ruta/al/directorio-de-ensayo
```

En el navegador del mismo equipo, abrir `http://127.0.0.1:8765/Analizador_YuGiOh.html`, verificar respuesta y build, y operar con el lector. Para vista remota, usar sólo el enlace de portal que ofrezca la plataforma. No abrir puertos de navegador administrados ni cambiar políticas de red. Parar el servidor al terminar. El origen HTTP tiene almacenamiento distinto al origen de archivo; probar guardado, actualización y recuperación en cada origen admitido y no transferir resultados entre ellos.

## Ejecución finita: tres flujos y cobertura

Preparar un JSON o YDK de ejemplo, un informe válido y una copia deliberadamente inválida en un directorio de ensayo. Conservar el estado previo cuando se prueban errores. Usar sólo datos de ensayo. El operador debe poder cancelar cada tarea; un impedimento se registra `BLOCKED`, un fallo observado `FAIL` y lo no ejecutado `NOT_RUN`.

| Flujo del JSON | Acciones que se deben operar con el lector o en el equipo físico | Evidencia concreta |
| --- | --- | --- |
| `open-import` | Abrir y reconocer título, enlaces de salto y regiones; importar JSON y YDK mediante el selector nativo; comprobar Main/Extra/Side; editar cantidades, formato y zona; intentar una importación inválida y comprobar que conserva la baraja. | Nombres, roles, estados, mensajes de error y resultado realmente anunciados; orden de foco; interacción con selector y descargas. |
| `play-save-resume` | Calcular/analizar; cargar uno de los ejemplos incluidos y operar sus pasos; comprobar objetivo, búsqueda, replay y deshacer; exportar y reanudar el informe; rechazar un informe inválido sin perder el laboratorio; guardar, cerrar y reabrir. | Anuncios de progreso y finalización; cambios de estado; lectura de resultados e informes; archivo descargado y estado persistido después de recargar. |
| `keyboard-assistive` | Repetir navegación sin ratón o con gestos nativos: saltos, formato, zona, paneles y diálogos; probar cierre y retorno del foco; leer controles deshabilitados y su explicación. Recorrer pools, procedencia/identidades y advertencias; probar actualización, cancelación y un error controlado de red; revisar copia, recuperación y persistencia sin destruir el estado previo. | Lo anunciado por el lector ante selección, expansión, alerta y error; foco visible, secuencia y retorno; advertencias comprensibles; cancelación, almacenamiento y recuperación observados. |

En Traditional, revisar una lista guardada independiente y el estado de vinculación; operar «Vincular lista guardada a TCG activa» con teclado o gestos del lector. Usar una baraja de ensayo con lista y pool declarados: las cartas, zonas, fechas, pool y selección de lista de esa baraja deben conservarse. Registrar lo que realmente anuncia el lector al cambiar el estado o deshabilitarse el control, incluida cualquier repetición de descripciones. Esta tarea se añadió al CSV, que conserva veintiuna tareas pendientes y tres flujos; no constituye una ejecución.

En el último flujo incluir texto al 200%, ampliación/reflujo al 400% o ancho equivalente de 320 píxeles CSS, contraste aumentado y movimiento reducido. En teléfono físico, comprobar orientación, zoom permitido y gestos táctiles del lector. Registrar tamaños/configuración y elementos que se cortan, se solapan, pierden foco o requieren desplazamiento horizontal. Revisar también contraste de gráficos, imágenes y fondos compuestos; los valores computados de texto por sí solos no completan esa evaluación.

Por cada tarea, rellenar `registro-anuncios-NOT_RUN.csv`: acción exacta, resultado esperado, anuncio o salida real del lector con marca temporal, resultado observado, archivo de audio/vídeo/notas y fallo abierto. No escribir anuncios esperados como si se hubieran oído. Cuando no haya lector, la celda de anuncio queda `NOT_RUN`. Un informe resumido no sustituye las notas por tarea.

## Evidencia y revisión

Guardar los archivos de prueba, la versión del lector y navegador, el informe JSON, las notas y, cuando sea posible, una grabación del audio o visor de voz del propio lector y la interacción de pantalla. Incluir hash de cada evidencia y los tiempos que enlazan las notas con la grabación. No grabar credenciales ni archivos ajenos al ensayo.

El revisor verifica build/hash contra el HTML probado, procedencia del informe y grabación, uso real del lector y/o equipo físico, cobertura de los tres flujos y extensiones anteriores, resultados y fallos pendientes. La importación del JSON sólo comprueba su estructura y declaraciones. No constituye verificación independiente, conformidad WCAG completa ni cierre automático. C30 y C31 permanecen abiertos hasta esa revisión y las correcciones necesarias.

Protocolo base del repositorio: `docs/PRUEBAS_MANUALES_ACCESIBILIDAD_DISPOSITIVOS_R23.md`. Pendientes de la entrega: `docs/ANALISIS_PENDIENTES_REVISION28.md`.


R30 añade cinco tareas al CSV para Skills del Side, borradores de cantidades, rechazo seguro, detalles por teclado y foco al añadir copias. Todas permanecen NOT_RUN. Las 24 comprobaciones del editor y 16 del catálogo son automatizadas, con datos de ensayo; no son resultados del operador.
