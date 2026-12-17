# Mirrorjade R37: referencia y matriz de reglas

Revisión de fuentes: 2026-12-16T22:26:09.722496+00:00. Esta matriz expresa resultados semánticos esperados; no sustituye resultados de pruebas. Las fuentes japonesas son OCG; el texto inglés oficial corresponde a TCG. No se certifica completitud del motor, identidad oficial del passcode local, legalidad competitiva ni actualidad global.

Se preservan los originales HTML, recibos con URL/fecha/SHA y textos derivados. `inventory.json` separa captura HTTPS validada de referencias locales secundarias y de los dos primeros errores EPERM del sandbox. Ningún certificado TLS se desactivó.

| Caso | Escenario | Resultado esperado | Base |
|---|---|---|---|
| R01 | Fusion Summoned in owner MZONE; rival Blackout actually destroys to GY | Offer optional GY trigger after complete current Chain; no delayed record yet | EN;JP supplement;script68 |
| R02 | Same departure; controller declines in SEGOC | Record decline; no activation, cost, named use or delayed destruction | EN;script e2 TRIGGER_O |
| R03 | Same departure; optional CL activated and resolves unnegated | Create independent current-turn delayed End destruction only on resolution | JP supplement;script regop |
| R04 | Rival makes leave by face-up banishment directly | Offer optional trigger in face-up banishment; no GY activation inferred | JP supplement |
| R05 | Rival Albaz effect sends owner-controlled Fusion Summoned Mirrorjade as Fusion Material | Material is effect processing; sent physical card goes to owner GY; optional GY trigger after resolution/current Chain | EN;JP supplement;FAQ23560 by-player breadth;script regcon |
| R06 | Rival destroys Mirrorjade by battle | Optional trigger can activate in Damage Step after actual departure | JP supplement;script DAMAGE_STEP/DAMAGE_CAL |
| R07 | Blackout activation/effect negated before destroying Mirrorjade | No departure; no trigger/schedule | Physical event requirement |
| R08 | Spark protection prevents Mirrorjade destruction | No departure; consume only actual shield effect as modeled; no trigger | Physical event requirement |
| R09 | Destruction replacement prevents actual departure | No Mirrorjade departure trigger; replacement itself creates no activation | Physical event requirement |
| R10 | Owner card sends/destroys own owner-controlled Mirrorjade | No trigger: cause is not opponent | EN;script rp |
| R11 | Owner-controlled Mirrorjade leaves through game rule without opponent card | No inferred opponent-card trigger | EN;script rp;exclude unreviewed rules |
| R12 | Fusion Summoned Mirrorjade is controlled by non-owner when it leaves | No trigger, whichever player supplied departing effect | EN;JP supplement |
| R13 | Control returns to owner before eventual opponent-card departure | Eligible if Fusion qualification is still present; ownership and prior control are separate facts | EN;JP supplement |
| R14 | A declared starting field is labeled only DECLARED_STARTING_FIELD/properlySummoned | No witnessed Fusion qualification may be invented from setup | Local provenance scope;not a rules prohibition on real prior Fusion |
| R15 | Fusion Summoned, then sent GY, then Monster Reborn Special Summons it, then rival destroys | No new departure trigger: revival is not Fusion Summon even though proper first-summon qualification persists | EN FusionSummoned;technical core ops184/223 |
| R16 | Fusion Summoned Mirrorjade is set then flips face-up or leaves face-down | FusionSummoned qualification survives; departure may trigger in public destination | JP supplement explicit |
| R17 | Fusion Summoned Mirrorjade is temporarily banished then returns without new summon | FusionSummoned qualification survives; do not clear merely for field-stay counter | JP supplement explicit |
| R18 | Rival Compulsory returns it to face-down Extra Deck | No departure effect activation | JP supplement;2020 notice |
| R19 | Monster returns to Main Deck | No effect activation there unless text explicitly specifies it; Mirrorjade does not | 2020 notice |
| R20 | Rival banishes Mirrorjade face-down | No departure effect activation | JP supplement |
| R21 | Leaves field to GY, then same Chain moves it to face-up banishment BEFORE trigger activation | No activation: it did not remain at first activation location | 2020 notice;FAQ23934 |
| R22 | Destroyed to GY and immediately banished during SAME effect resolution | No activation from later banishment or GY | FAQ23934 exact |
| R23 | GY→banishment→GY return cycle BEFORE trigger activation | No restored opportunity from physical UID/location match; original stay broken | 2020 notice;FAQ23934;continuous-stay interpretation |
| R24 | Departure CL activated from GY, then Crow banishes source in response | Existing activated effect can resolve and schedule; source need not stay for regop | JP supplement (source independence EP);script regop no relation condition;Mechaba FAQ distinguishes negation and movement |
| R25 | Spirit negates departure activation from GY | No delayed schedule; GY-only response eligibility | Core priority adapter;script regop only upon resolving CL |
| R26 | Mechaba negates departure activation and banishes same GY source | Physical matching cost remains paid; no schedule | Retained official Mechaba FAQ16041/22388/23949;core priority adapter |
| R27 | Departure activates from face-up banishment | Mechaba may negate; Spirit GY-only cannot respond merely by monster type | Activation-zone-specific existing adapters |
| R28 | Mirrorjade negated while on field then leaves to GY | Do not carry field instance negation to new GY activation; unreviewed persistent/name negation requires separate packet | Location separation;bounded reviewed adapters |
| R29 | Successful schedule, then source changes zone, revives or changes controller | Delayed destruction persists for scheduling player and current turn | JP supplement explicit source need not remain;script field effect registered tp |
| R30 | End Phase delayed processing | No Chain Link or target selection at departure activation; destroy current opponent-controlled monsters when applied | EN;JP supplement;script desop |
| R31 | New monsters enter rival field before End processing; old ones have left | Destroy monsters currently controlled by opponent, not remembered departure-time list | EN;script desop |
| R32 | Current opponent monster has valid destruction protection/replacement | Apply actual effect-destruction protection/replacement; no targeting immunity inference | Non-targeting script desop;bounded D.destroyByEffect |
| R33 | No opposing monsters at End Phase but later they arrive in same End Phase | Do not consume delayed record while empty; apply once monsters exist, or expire at End close | Secondary script descon/reset;avoid overclaiming official empty-field timing |
| R34 | No opposing monsters throughout End Phase | Expire at end of that turn; do not carry into later turns | EN this turn;secondary script reset PHASE_END |
| R35 | Two independently qualifying departures or copies during same turn | No printed name/code/turn limit for departure; keep independent per-event effects; dedup same event only | EN;JP text;script e2 no CountLimit |
| R36 | Quick banish effect already used or its next-turn skip flag exists | Does not block separate optional departure effect | EN separate effect sentences;script e1 vs e2 |
| R37 | Stardust Dragon/My Body as a Shield response to departure activation | Not legal on basis of future destruction; no immediate destruction in CL | FAQ23496 explicit |

La información suplementaria oficial confirma expresamente que voltear boca abajo y desterrar temporalmente con retorno conservan la condición de Invocado por Fusión. Una nueva Invocación Especial por Monster Reborn no es una Invocación por Fusión. El motor debe distinguir estos hechos del permiso de revivir una carta correctamente invocada con anterioridad.

La FAQ23934 exige conservar la primera ubicación a la que llegó al salir hasta que pueda activar. La independencia de la fuente tras la activación o después de programar el efecto diferido no restaura una oportunidad que ya se perdió antes de activar.

El script c44146295 se usa sólo como referencia técnica secundaria, nunca como código ejecutable. Su e2 no tiene límite por código, nombre ni turno. El límite y restricción del destierro rápido pertenecen al efecto e1.
