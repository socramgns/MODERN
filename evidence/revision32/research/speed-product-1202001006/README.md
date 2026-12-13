# Expediente acotado: un producto Speed Duel

Se conserva un roster de **cinco CIDs** de `SPEED DUEL: TRIALS OF THE KINGDOM Sneak Peak` (PID `1202001006`) y su fecha de publicación observada: **30 de noviembre de 2019**. Este expediente sólo completa esa extracción documental. No instala un pool ni cierra C29.

El HTML y los dos recibos/testigos retenidos se copian **sin modificar sus bytes** del paquete de investigación R29. La captura original es del **10 de diciembre de 2026**. Su declaración de transporte HTTPS pertenece a aquella captura; este expediente no hace solicitudes ni autentica de nuevo el origen.

Las cinco filas tienen un candidato técnico único por nombre principal exacto y categoría Monster/Spell/Trap, calculado de nuevo contra el catálogo incorporado fijado por SHA-256. **Ningún passcode se selecciona como identidad oficial.** `selectedPasscode`, región, código de impresión y testigo del símbolo Speed siguen vacíos. El locale inglés no establece una región.

La fecha del producto tampoco establece la fecha de vigencia de todos los pools regionales o de eventos. Un roster de producto no es el conjunto completo de cartas legales de Speed Duel. El expediente no acredita Skills, todos los productos, promociones, desbloqueos ni reglas históricas.

Verificación sin red desde la raíz del repositorio:

```sh
python3 evidence/revision32/research/speed-product-1202001006/verify_product.py
```

El verificador comprueba cada archivo del paquete por tamaño y hash; vuelve a extraer título, fecha, total, CIDs, nombres y categorías del HTML; coteja el testigo retenido; exige los hashes del catálogo y manifiesto del repositorio; y recalcula las cinco coincidencias técnicas. Falla si falta cualquiera de esos archivos, cambia la fuente fijada o se promueve una candidatura a identidad/impresión/pool oficial. Los hashes prueban integridad de bytes, sin convertir la declaración histórica de origen en una autenticación nueva.

Para completar la identificación de estas cinco impresiones hacen falta fuentes que vinculen explícitamente CID, passcode impreso, impresión, símbolo Speed y jurisdicción/fecha. Las candidaturas por nombre no sustituyen esa evidencia. El importador actual de pools conserva listas planas de IDs declarados; no consume ni autentica este expediente de procedencia.
