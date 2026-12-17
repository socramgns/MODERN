# Investigación de datos y formatos · R37

Paquete externo al runtime, cerrado sobre los bytes capturados el **16 de diciembre de 2026** y las copias históricas señaladas. Conserva diez respuestas HTTP 200 nuevas: siete HTML y tres PNG, con recibos y SHA-256. Dos intentos iniciales fallaron antes de HTTP en ejecución restringida y se conservan como BLOQUEADOS. Las consultas posteriores con acceso de red autorizado mantuvieron CA normal y proxy heredado. No se repitió un host que hubiera denegado HTTP ni se desactivó TLS.

- [Speed](speed/README.md): nueva página comercial SBTK, cinco detalles históricos R34 copiados sin modificar y un dossier separado con cinco candidatos, seis cuerpos y siete citas. El `preview` del módulo real resultó válido con cero escrituras y selecciones; no se instaló.
- [Estadísticas por CID](stats/README.md): tres detalles oficiales transcritos, seis ediciones y tres muestras PNG sin passcode. Skull Buggy queda documentalmente ligado a SGX4-END22. La propuesta por CID no es importable al catálogo.
- [Alcance y estados](review-status.json): inventario de intentos, resultados negativos, bloqueos de evidencia y límites de las propuestas.
- [Documento R37](../../../docs/REVISION_DATOS_FORMATOS_R37.md): resultados y requisitos pendientes de C29.

El roster BLAR es evidencia negativa de esa consulta: no contiene Skull Buggy. Los rosters, búsqueda, detalles e imágenes son pasos dependientes, no confirmaciones independientes de un mismo hecho. Los cinco detalles copiados de R34 mantienen sus fechas históricas del 13 de diciembre; su copia no representa una nueva descarga. Los ledgers R32/R34 son revisiones históricas, no documentos nuevos de la fuente.

Los datos exactos se conservan por CID oficial. Los candidatos técnicos y los registros legacy no se consideran equivalentes por nombre. Las tres estadísticas legacy desconocidas pertenecen a tres de las 98 identidades pendientes. Hay cero migraciones, cero transferencias, cero passcodes oficiales nuevos seleccionados y ningún pool instalado; la puntuación sigue provisional y C29 abierto.

`manifest.json` enumera tamaño y SHA-256 de todos los archivos de este paquete salvo el propio manifiesto, y liga también el documento R37. Su verificador de integridad es de sólo lectura, sin red, suites de aplicación, build, Git ni CI:

```sh
python evidence/revision37/research/verify_research.py
```

La comprobación verifica conservación y transcripción; no autentica retrospectivamente fuentes históricas ni acredita vigencia o legalidad. Los scripts de captura se conservan como procedencia y **no se deben ejecutar para verificar el paquete**. Los scripts de construcción documentan la extracción y no forman parte de la verificación; volver a ejecutarlos regenera los metadatos derivados y exige renovar el inventario.
