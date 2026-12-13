# Blackout desterrada y Ficha Swordsoul · R32

- El perfil nuevo implementa únicamente el disparo opcional de Blackout (14821890) desterrada boca arriba. No añade su activación normal de destrucción.
- El disparo nace de una copia física movida realmente por coste o efecto. Un campo inicial declarado no inventa la activación. La copia debe seguir en la misma permanencia en el destierro para activar; una vez activada, salir de esa zona no impide por sí mismo resolver.
- El uso por nombre y jugador es independiente del otro efecto de Blackout y se consume al activar. Es un efecto de Trampa, velocidad 1, no una activación de Carta de Trampa ni un efecto de monstruo. Los negadores existentes que no lo admiten siguen excluidos.
- Se ordena con Chengying después de terminar la cadena previa. No se duplica la implementación de Chengying. El destierro por sí mismo no abre una ventana falsa de Droll.
- La Ficha conserva UID, propietario, inventario, zona y posición. Su restricción del Extra corresponde al jugador que la invocó y termina cuando esa Ficha deja la Zona de Monstruos. La comprobación se comparte con los procedimientos heredados.
- Las elecciones de Chixiao, las zonas/posiciones, deshacer, exportar, importar y replay conservan sus pruebas físicas. Un perfil de Ficha incompatible y los modos de composición no admitidos rechazan los nuevos costes antes de pagarlos.
- El ejemplo Blackout se incluye en el selector del HTML; los 32 ejemplos anteriores se conservan. Damage Step y la destrucción normal de Blackout continúan pendientes; su exclusión es un límite del modelo.

Los dos grupos nuevos se suman a los 126 comandos R31: 128 comandos, más sintaxis e integridad, completan 130 grupos. Los controles y límites anteriores se conservan. La puntuación sigue provisional y no se cierran C29, C30 ni C31.
