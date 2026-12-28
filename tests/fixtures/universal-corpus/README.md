# Corpus nativo de barajas físicas completas

`declared-decks.json` fija cuatro escenarios de regresión construidos para
ejercitar efectos concretos. Ambos jugadores declaran 40 cartas físicas de Main,
cinco cartas iniciales, el orden completo de las otras 35 y sus Extra Decks.
No son listas de torneo ni una muestra representativa de barajas competitivas.
La construcción técnica conserva zonas, familias de alias y copias; no acredita
legalidad oficial fechada de una lista o región.

Todos los campos se alcanzan jugando desde esas declaraciones iniciales. No se
colocan cartas arbitrariamente ni se inventan invocaciones o usos previos.

- **Spark, dos destrucciones:** el rival invoca Gemini Elf; Cyber Dragon y Ash
  Blossom se usan como materiales de la Invocación por Sincronía. Spark se
  protege a sí mismo, sobrevive al primer Dark Hole y es destruido por el segundo
  del mismo turno, sin una segunda activación disponible de su protección.
- **Spark, batalla y efecto:** Gemini Elf recibe Axe of Despair mediante su
  efecto nativo. Spark protegido ataca al monstruo de 2900 ATK, recibe 400 de daño
  y sobrevive; un Dark Hole posterior lo destruye. La protección de batalla y
  efecto consume el mismo uso.
- **Spirit, activaciones en Cementerio:** Dictator of D. paga el envío desde Deck
  y el descarte desde mano para revivir a Blue-Eyes. Blue-Eyes y The White Stone
  of Legend se usan como materiales de Spirit. Su negación responde al primer
  efecto nativo de White Stone en el Cementerio sin sacrificar a Spirit; una
  segunda White Stone enviada por Foolish Burial activa y resuelve su búsqueda
  durante el mismo turno, sin otra negación de Spirit disponible.
- **Melody y Alternative:** se conservan los passcodes físicos alternativos de
  Melody y Alternative. Melody paga un descarte y busca Blue-Eyes y otra copia
  de Alternative. La primera Alternative se Invoca de modo Especial mostrando
  Blue-Eyes; la segunda permanece en la mano y no puede volver a usar ese
  procedimiento durante el mismo turno.

Ejecutar desde la raíz del repositorio con las capturas y el core fijados:

```sh
node tests/universal_core_deck_corpus_native.mjs
```

Cada trayectoria se reproduce con otra instancia nativa y se valida otra vez
como historia importable con una tercera instancia. El informe
`.cache/universal/deck-corpus-native-report.json` identifica sus fuentes, fixtures,
bindings y hashes de las trazas. Las trazas, decisiones y declaraciones completas
se escriben en `.cache/universal/deck-corpus/`.

Estas trayectorias explícitas no demuestran que la búsqueda acotada encuentre
esos combos ni que sean las cinco mejores recomendaciones. Tampoco certifican
el resto de los efectos del catálogo.
