# Chixiao y reparación de Skills · R31

El HTML único conserva la puntuación estructural provisional y las funciones existentes.

- Chixiao añade una opción de destierro boca arriba por efecto para Mo Ye (20001443) y Longyuan (93490856). Su búsqueda a mano conserva el alcance y el payload anteriores. Emergence, Blackout y Taia no se incorporan a este nuevo subconjunto; sus interacciones necesitan modelado adicional.
- Las acciones atómicas y la cadena Chixiao CL1/Mo Ye CL2 admiten el destino nuevo. En SEGOC explícito, activar no fija carta ni destino; se seleccionan al resolver. La negación de activación o efecto consume el uso compartido de Chixiao. Ash sigue siendo elegible para ese efecto con posible adición a mano.
- Se conserva UID, propietario, inventario y mezcla del Deck; el destierro queda boca arriba y no genera un evento de búsqueda. Un robo real de Mo Ye sí puede habilitar Droll. La observación de destierro de Chengying usa su implementación ya existente.
- Los selectores y las trazas distinguen mano y destierro. Deshacer, importar/exportar y reejecutar mantienen la copia física y rechazan elecciones manipuladas.
- La regresión causal fija el catálogo incorporado mediante la configuración pública de actualizaciones. Conserva las 71 comprobaciones anteriores y añade dos que verifican el aislamiento y la estabilidad de datos. El primer CI del candidato falló en ese grupo; su resultado 127/128 se conserva como rechazado. La prueba local sin cambios pasó y un diagnóstico observó actualizaciones reales en esa misma página; no se recuperó la aserción remota exacta. Los grupos específicos de actualización y la prueba con proveedores reales siguen vigentes.
- Cantidad cero permite retirar una carta no Skill importada por error en Skills. Las asignaciones positivas inválidas siguen rechazándose y las otras zonas conservan sus cartas y metadatos.

Los tres grupos nuevos son `chixiao_banish_r31`, `editor_recovery_r31` y `chixiao_r31_in_browser`. Los 123 comandos R30 conservan argumentos y orden: 126 comandos, más sintaxis e integridad, completan 128 grupos. Se amplía sólo el presupuesto global del paso de 70 a 85 minutos; límites individuales, aserciones y controles nativos se conservan.

Las referencias Lua guardadas son fuentes técnicas secundarias y se vuelven a comprobar por hash; no certifican todos los rulings ni autentican de nuevo el origen. No se amplía el catálogo ni el número de IDs o manejadores registrados. C29/C30/C31 siguen abiertos; las pruebas virtuales no aportan uso real de lector ni equipos físicos.
