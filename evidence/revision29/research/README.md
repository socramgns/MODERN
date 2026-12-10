# Investigación conservada del 6 de diciembre de 2026

Este directorio conserva investigación auxiliar con fecha de captura **2026-12-06**. Incorporarla después al repositorio no actualiza la fecha de las fuentes. Los ocho HTML retienen exactamente los bytes públicos guardados; los recibos sólo incluyen metadatos seleccionados, sin cabeceras crudas ni cookies. No hay PDF recuperado para los intentos fallidos.

Los trece intentos del grupo `source-research` dieron seis respuestas HTTP 200, seis fallos del túnel proxy con 403 y un HTTP 404. Los dos HTML históricos y el intento de redirección histórico se contabilizan separadamente. Una respuesta 200, un enlace oficial o un hash válido no acredita actualidad, integridad de un pool o legalidad regional.

`witnesses/` permite revisar 25 productos Speed Duel, una lista de 198 CIDs de Battle City Finals, 938 filas históricas de productos y una lista de 250 CIDs de Dark Beginning 2. Los CIDs de Neuron no se convierten en passcodes de la aplicación. Las cantidades físicas de la caja y el número de CIDs únicos tienen unidades distintas. Ningún JSON declara lista actual, pool completo, certificación oficial ni criterios cerrados.

`manifest.json` enumera tamaño y SHA-256 de todos los archivos de este directorio salvo el propio manifiesto. La verificación no usa red ni modifica archivos:

```sh
python evidence/revision29/research/verify_research.py
```

El verificador vuelve a extraer filas con el analizador HTML de la biblioteca estándar, contrasta los testigos JSON y verifica los hashes. Las extracciones iniciales se obtuvieron separadamente mediante patrones sobre las capturas. Esto comprueba la transcripción y conservación de esos bytes, no la suficiencia de las fuentes para C29. El análisis de alcance y trabajo pendiente está en [la investigación R29](../../../docs/INVESTIGACION_FORMATOS_R29.md).
