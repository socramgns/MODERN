# Droll en prioridad explícita · R33

- Droll (94145021) activa desde mano como efecto rápido de monstruo, velocidad 2. La copia física paga SEND_GY al activar. El bloqueo para ambos jugadores llega al resolver y dura el resto del turno; no existe un HOPT añadido por el modelo.
- Sólo se observan adiciones físicas del Main Deck a la mano del adversario dentro de resoluciones registradas con cadena explícita. La oportunidad nace al terminar toda la cadena; Draw Phase, Damage Step, recuperaciones del Cementerio y retornos desde campo/Extra quedan excluidos.
- La oportunidad persiste tras un pase, durante SEGOC y mientras se construye la cadena siguiente. Sellar esa cadena o pasar dos veces sin eslabones la consume. La carta añadida no necesita seguir en la mano para conservar la condición ya observada.
- Mechaba puede negar la activación, pero el coste de Droll ya en Cementerio no se destierra desde su antigua mano. Spirit y Ash no reciben una elegibilidad falsa.
- El puente de Mo Ye admite Invocación Normal y procedencia real del Monster Reborn registrado desde Cementerio, con identidad física y permanencia verificadas. No implementa Mo Ye por Volteo ni todas las Invocaciones Especiales. Aleister mantiene Normal/Volteo.
- Se conservan el modo atómico anterior, costes físicos, límites, deshacer, exportación/importación, búsqueda acotada y replay. El ejemplo Droll se suma a los 33 anteriores; las sondas QA se excluyen de trazas causales.

Dos grupos nuevos se añaden a los 128 comandos R32: 130 comandos más sintaxis e integridad completan 132 grupos. Los controles y presupuestos anteriores se conservan. La puntuación sigue provisional y C29/C30/C31 continúan abiertos; la destrucción normal de Blackout sigue pendiente.
