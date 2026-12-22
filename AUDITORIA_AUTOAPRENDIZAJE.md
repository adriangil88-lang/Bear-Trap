# Auditoría por autojuego de la IA (Bear Trap)

Herramientas nuevas: `audit_play.js` (auditor), `audit_det.js` (determinismo), `cov_analyze.js` (cobertura V8 unida),
y pruebas por frase añadidas en `cov/` (112 pruebas, 0 fallos).

## Qué hace el auditor
La IA juega contra sí misma (niveles fácil/medio/difícil, escenarios estándar/introductorio/In Medias Res, handicaps, aprendiendo
durante la partida) y, en un segundo modo, con agentes **aleatorios** (que eligen cualquier opción legal y llegan a ramas raras).
En cada decisión y cada turno comprueba, con un cálculo independiente sacado del texto del reglamento:

| Regla (reglamento) | Comprobación |
|---|---|
| 3.2 Control de áreas | `controlOf` del motor == recálculo propio (incluye combates pendientes) en todas las áreas, cada turno |
| 4.0 Marcadores | Fatiga/Control 0–8 mientras sigue la partida; **toda** variación tiene una causa de 4.0 (libro de cuentas); sin bajadas ni subidas >1 fuera de Ginebra; DRAF no da Fatiga |
| 4.0 Ginebra (autopista, ciudades, URSS, Determinación rusa) | deltas de Control/Fatiga tras cada Conversación == recálculo independiente (BFS de autopista propio) |
| 4.0 Victoria instantánea y final | Kabul insurgente / sin insurgentes en Afganistán nunca persisten; el final por Fatiga/Control sólo con 9; ganador de la 7ª Conversación == comparación Control/Fatiga; empate = ambos pierden |
| 2.x Componentes | recuento por tipo, sin duplicados, ubicaciones válidas, restricciones de bando/terreno, orientaciones permitidas |
| Cartas | conservación del total de cartas de cada bando (mano+mazo+descartes+retiradas+disponibles+mesa) |
| Decisiones | toda opción elegida es legal (índice en rango, nunca sin opciones) |
| Determinismo | misma semilla y mismos agentes → misma partida (30 semillas) |

## Resultados
- ≈2.400 partidas en total (≈1.100 con la versión final), ≈1,8 M decisiones, 85 tipos de decisión distintos ejercitados, ≈8.000 Conversaciones de Ginebra.
- Versión final: **0 incidencias** en 1.100 partidas (400 de la IA y 700 aleatorias), 0 diferencias de determinismo, regresión completa OK
  (test.js, rules_test.js, 112 pruebas por frase, undo 30/30, guardar/cargar 25/25, inv.js).
- El autojuego encontró **4 fallos reales del motor**, ya corregidos y con prueba:
  1. **Determinación rusa jugada con otra copia ya sobre la mesa**: la primera carta se perdía. Ahora ambas se quedan en la mesa y vuelven al descarte en Ginebra.
  2. **Intervención de la CIA tras Puente aéreo/Transporte aéreo**: faltaba el +1 de Fatiga por jugar la carta (4.0: «+1 por cada jugada de Medios occidentales e Intervención de la CIA»). Corregido.
  3. **Fortaleza del señor de la guerra** quedaba con orientación Desordenada al perder combate (la orientación no importa y es inválida para ese bloque). Ahora no se toca.
  4. **Escenario introductorio**: el par forzado de Ginebra podía crear una carta inexistente si ya se había retirado/cambiado una copia. Ahora sólo se añaden las copias físicas que quedan.
- Con el oráculo se descartó un falso positivo propio (combates pendientes cuentan como controlados por el defensor, 3.2): el motor estaba bien.

## Cobertura de código (V8, líneas con código del motor: 1.776)
- Autojuego (IA + aleatorio): 1.684 líneas. Pruebas por frase: 1.179. Unión: 1.697.
- No ejercitado por ninguno (reglas, revisado a mano contra el reglamento): casi todo es código defensivo inalcanzable
  (`airlift` hacia área con insurgentes —prohibido—, parada en SSR→SSR tras arrollar —Soviéticos no pueden ser arrollados en SSR—,
  comprobaciones de error, y la ayuda de «bloqueo» de la interfaz). Las ramas de bajas por Emboscada, Medios occidentales ante arrollamiento,
  CIA aérea con 2 bloques y parada del insurgente tras cruzar frontera internacional **no estaban probadas** y ahora lo están.
- La IA (07_ai) y deshacer/guardar (08_undo) se prueban por separado (undo_test, save_test).

## Oráculo independiente de combate (8.5 y 8.6) — añadido después
`COMBAT=N node audit_play.js 1 1 salida.json` genera N combates sintéticos con tableros aleatorios (bloques de ambos bandos en el área y en las adyacentes,
orientaciones, manos con cartas estratégicas, agentes aleatorios) y comprueba cada resolución con un cálculo propio:
ganador y desempate (Fortaleza del señor de la guerra), orden de bajas por las 5 categorías, parada exacta al alcanzar la diferencia,
si no se alcanza caen todos los elegibles, ningún comprometido adyacente cae de más, retirada (no a Irán/Pakistán, no a la URSS el insurgente,
no a áreas con enemigos ni a los orígenes del ataque, topes por frontera 1/2/3 y 3/2/1, bloque eliminado sólo si no tenía destino libre),
estado de los ganadores (Mobilized o Disordered), Fatiga exacta por bajas soviéticas y Control por la Fortaleza.
- **Validación del propio oráculo (pruebas de mutación):** se introdujeron 5 fallos deliberados en el motor (orden de categorías, tope de autopista,
  valor de la Fortaleza, valor de Emboscada Muyahidín sobre frontera difícil, desempate, retirada a área enemiga) y el oráculo detectó 4 de 4 no equivalentes
  (el quinto, `rem<0`, es equivalente al original). Sin esta prueba el oráculo no valdría nada: el autojuego normal apenas llega a combatir
  (≈6 combates por 100 partidas con agentes aleatorios), por eso hace falta el generador de combates.
- Resultado en el motor real: **≈500.000 combates sintéticos + ≈2.000 de partidas reales, 0 incidencias.** Motor sin cambios en esta fase.

## Límites (honestos)
- Sin oráculo propio: el Impacto por orientación y compromiso (8.3, cubierto por pruebas por frase), los Desafíos de lealtad (8.4), la reposición de manos (8.6.5) y la elección de Artillería capturada (8.6.4).
- Un oráculo escrito por la misma persona que el motor puede compartir malentendidos: por eso se contrastó cada discrepancia con el texto del reglamento.
- No hay erratas/FAQ de la editorial que contrastar (no existe FAQ); el Playbook se usó para los escenarios.


## Oráculos independientes de compromiso, impacto, lealtad, artillería y reposición (8.3–8.6.5)

Añadidos a `audit_play.js` (activos en partidas completas y en el fuzz `COMBAT=N`):
- **8.3 compromiso**: recalcula qué bloques pueden comprometerse (gratis: Señor de la guerra, Emboscada defensora, DRAF en ciudad; por carta: tipo de carta; Emboscada defensora adyacente en Afganistán; Apoyo de fuego atacante no por frontera difícil) y compara con `commitOptions`. También la iniciativa (menor impacto; empate → insurgente salvo Señor de la guerra).
- **8.5 impacto**: recalcula el total de cada bando desde los bloques comprometidos (valores por orientación, pareja de Lashkar en Emboscada 1+2, Muyahidín en Emboscada 2/3 por frontera difícil, Guerreros de Dios).
- **8.4 lealtad**: se ofrece sólo con carta y blanco válido; éxito/fallo según carta revelable y Determinación rusa (que se ofrece sólo si se tiene y cuyo efecto coincide con la elección); estado posterior (DRAF eliminado / Infantería desordenada, bloque de sustitución).
- **8.6.4 / 8.6.5**: la Artillería capturada se ofrece sólo con Lashkar en el área y Artillería disponible; el máximo de reposición = cartas jugadas + bloques eliminados; retirada de Desertores por Infantería eliminada.

**Bugs reales de motor hallados y corregidos con ellos**
1. Pareja de Lashkar en Emboscada: si un Lashkar era eliminado por un desafío de lealtad, el contador de pareja no bajaba (el bloque cambiaba de orientación antes de comprobarlo) y el siguiente Lashkar valía 2 en vez de 1.
2. El bloque Spetsnaz ya comprometido podía ser recolocado por una nueva carta Spetsnaz en el mismo combate (cambiando su orientación y su impacto).
3. (Antes de esto) Artillería capturada: el jugador ahora elige qué Lashkar se sustituye (carta `art_lash`; la IA aprende esa decisión).

**Validación por mutación** (cada mutante debe ser detectado): pareja de Lashkar, DRAF que no se une, carta reveladora que no cancela, Determinación rusa sin efecto, Emboscada defensora adyacente, Apoyo de fuego por frontera difícil, Desertores sin retirada, máximo de reposición, Guerreros de Dios sin sumar: **9/9 detectados**.

**Resultados**: 20 000 combates sintéticos y 300 partidas aleatorias + 60 de IA: 0 discrepancias. Regresión: cov 113/113, test, rules_test, undo, save, determinismo OK.

**Límites**: el fuzz usa agentes aleatorios; el oráculo de lealtad anidada (un desafío dentro de otro) se omite en el resultado exterior para evitar falsos positivos; el reglamento no define el orden del Muyahidín «aleatorio» (se acepta cualquiera del depósito).


## Oráculos independientes de movimiento, Reabastecimiento, cartas estratégicas y Ginebra (6.1.1–6.1.3, 7.0–7.2, 9.0, 10.0)

Nuevo módulo `audit_oracles2.js` (engancha en `instrument()`; escrito desde el reglamento y las notas del playbook, sin llamar a la lógica del motor) y tres fuzzers de escena (`FUZZ=geneva|cards|move FN=N node audit_play.js 1 1 salida.json`) que montan tableros, manos y mazos aleatorios (incluidos montajes de arrollamiento).

- **Activación (6.1.3)**: tipos ofrecidos según la mano (0/1/1/2 cartas), máximo de áreas (1/3/6), áreas y bloques activables (no Desordenados, no Fortaleza, no movidos), «Hecho», «Mover el grupo» sólo si hay movimiento posible, orientaciones.
- **Movimiento (7.0, 7.1)**: recalcula la asignación de movimiento (autopista +1/+2, Marcha forzada, Sólo Blindados, frontera difícil, 4-6 y 7-9 bloques), tamaño de grupo ≤ 9, una vez por frontera y turno, un bloque en un solo grupo, DRAF a la URSS, soviéticos a Irán/Pakistán, insurgentes a la sede, PNR, paradas obligatorias (frontera internacional, SSR→SSR, área con enemigos), Puente aéreo y Transporte aéreo.
- **Arrollamientos (7.2)**: umbral 4×/3×(Blindados)/5×(Lashkar), nunca en Ciudades, soviéticos no arrollables en SSR, soviéticos sólo por autopista, Fatiga por Infantería/Blindados/Spetsnaz eliminados, Medios occidentales.
- **Reabastecimiento (6.1.1)**: descartes (mitad hacia arriba), bloques Desordenados→Movilizados, DRAF (1 por Ciudad, descarte por cada uno), Muyahidín (3 cartas, desordenado, área con insurgentes), Lashkar/Rumores (1 carta, ≤ mitad redondeada hacia arriba, 1 por Pueblo, sin Pueblos devastados).
- **Cartas de acción (9.0)**: Ataques aéreos, Fuego normativo, Spetsnaz, Corazones y mentes, Determinación rusa, PNR, Patrullas fronterizas (acción y reacción), Guerreros de Dios, Señores de la guerra, León del Panjshir, Campos iraníes y paquistaníes, y la reacción de la CIA tras puente/transporte aéreo: opciones ofrecidas, efecto sobre bloques/marcadores/manos y cancelaciones.
- **Ginebra (10.0)**: pasos 1 (Rumores en SSR), 5 (un bloque por Ciudad a la sede, Movilizado; si no hay, mitad de DRAF a Desordenado), 6 (Fortaleza y Rumores sólo en áreas válidas), 7 (≤ 2 cartas; soviéticas idénticas, insurgentes distintas; descarte barajado) y Determinación rusa.

**Fallos reales del motor hallados y corregidos**
1. **Patrullas fronterizas (reacción)** sólo eliminaba el primer bloque de un grupo de varios (la comparación de área se evaluaba después de mover el primero).
2. **Determinación rusa (Acción)**: la Infantería recuperada entraba siempre Movilizada; la carta dice «set to any orientation» → ahora elige el jugador.
3. **Corazones y mentes**: colocar DRAF era opcional; el texto es obligatorio («Place 1 Disordered DRAF in each Soviet-controlled City»). Sólo elige el jugador en qué Ciudades si faltan DRAF.
4. **Determinación rusa en la mesa**: la carta dice «al inicio de las próximas Conversaciones de Ginebra… luego descarta». El motor comprobaba el +1 tras retirar los Rumores de las SSR y descartaba la carta *después* de barajar (se perdía un ciclo de mazo). Ahora el +1 se comprueba al inicio (un Rumor en una SSR lo impide) y la carta se baraja con el resto; por cada copia en la mesa, +1. *(Lectura de la carta; el apartado 4.0 dice sólo «durante las Conversaciones».)*

**Validación por mutación**: 30 mutantes en movimiento, Reabastecimiento, Ginebra y cartas, más la reversión de los 4 arreglos: todos detectados tras reforzar el oráculo (los 3 primeros intentos no detectaban la Fortaleza en Ciudad, DRAF de Ginebra por exceso y la bajada de Fatiga de PNR; se corrigieron los oráculos).

**Resultados**: 20 000 combates + 4 000 Ginebras + 6 000 cartas + 10 000 movimientos sintéticos, 300 partidas aleatorias y 90 de IA: 0 discrepancias. Regresión: cov 121/121, test, rules_test, undo, guardado, determinismo.

**Límites**: los datos del mapa (adyacencias, tipos de frontera) son compartidos con el motor y no se verifican contra el tablero impreso; «Sólo Blindados» y el umbral de arrollamiento tratan el bloque de Rumores como neutro (lectura del ejemplo de 7.2); la CIA que elimina Rumores soviéticos en la sede no se comprueba; Landmines/Warriors-en-combate/Identidad tras combate sólo tienen las comprobaciones del oráculo de combate (8.x). Puntuación: Fatiga/Control se verifican por causa (libro de cuentas), por evento (arrollamiento, combate, cartas, CIA) y en cada Ginebra; el desempate final y las victorias instantáneas se recalculan al final de cada partida.


## Verificación sin límites: Minas, Guerreros de Dios, Identidad, Spetsnaz reactivo, libro global de Fatiga/Control, datos y mapa

Nuevo `audit_oracles3.js` (engancha en `instrument()`), `audit_datos.js` (datos estáticos) y `audit_mapa.py` (mapa contra la imagen del tablero).

- **Minas terrestres (8.1)**: se ofrece sólo al defensor soviético que la tiene; Medios occidentales sólo si el insurgente los tiene (+1 Fatiga); el insurgente elige entre todas las clases de bloque presentes (también Rumores y Fortaleza); exactamente una eliminación; sin Control por perder la Fortaleza con una carta; sin combate si no quedan insurgentes.
- **Guerreros de Dios**: oferta sólo con la iniciativa, la carta y un muyahidín comprometido; blancos = muyahidines comprometidos; impacto sumado = valor recalculado (Emboscada adyacente 2/3); Determinación rusa ofrecida sólo si se tiene y, si se juega, cancela sin cambios.
- **Spetsnaz reactivo**: oferta y destinos recalculados (adyacente, no infranqueable, no Irán/Pakistán, no controlado por insurgentes según 3.2).
- **La identidad afgana tras el combate**: oferta, bloques afectados (en el área o adyacentes no infranqueables, sin Rumores ni Fortaleza), orientaciones ofrecidas = todas las del tipo, ningún otro bloque cambia.
- **Libro global de Fatiga y Control**: un marcador paralelo recalculado desde hechos observables (bloque Infantería/Blindados/Spetsnaz que llega a eliminados, juego de Medios/CIA, PNR, Fortaleza eliminada en combate salvo Señores de la guerra), comparado en cada decisión (más de 560 000 comprobaciones por tanda). Ginebra se verifica con su oráculo propio y sirve de punto de resincronización. También comprueba el destino de cada bloque eliminado (Rumores soviéticos a la sede, DRAF a reserva, insurgentes a reserva).

**Fallos reales hallados y corregidos**
1. **Guerreros de Dios** retiraba el muyahidín sin eliminarlo; la carta dice «eliminate» y 8.6.5 da una carta extra por bloque eliminado → ahora es una eliminación.
2. **Artillería capturada** carecía de la orientación **Apoyo de fuego (2 de Impacto)** impresa en su pegatina (confirmada por el ejemplo del playbook: «Captured Artillery… Fire Support… 2 Impact»). Afecta a la activación, al compromiso gratuito desde áreas adyacentes y a La identidad afgana.
3. **Spetsnaz reactivo**: se aceptaban Pueblos vacíos como destino; 3.2 dice que un Pueblo es de control insurgente salvo que tenga bloques soviéticos. Ahora el destino se decide por el control del área.
   (Un cuarto cambio propuesto por el oráculo —contar las áreas con frontera infranqueable como adyacentes para la Identidad— se descartó: 7.0 dice que Irán, Pakistán y las SSR no se consideran adyacentes entre sí.)

**Datos y mapa**
- `audit_datos.js`: cantidades de bloques (30 soviéticos / 33 insurgentes), valores de pegatina por orientación y composición de mazos coinciden con las págs. 2–3 del reglamento; 3 Ciudades, 10 Pueblos, adyacencias simétricas, 4 fronteras infranqueables, Irán/Pakistán/SSR no adyacentes.
- `audit_mapa.py`: de las 146 aristas, los polígonos trazados sobre el tablero impreso se tocan exactamente en esos 146 pares (0 sobrantes, 0 faltantes). Tipo de borde medido en píxeles de la imagen: «difícil» (marrón grueso) y «local» (fino) se separan sin solapamiento salvo 1 caso límite (SSR Uzbek–z07, 0,091 frente a un umbral de 0,10, que queda como difícil); todas las 19 aristas de autopista (sin contar la sede) tienen píxeles de la ruta gris y ninguna arista no-autopista los tiene, salvo roces en vértices (Maymana–z01). Es una verificación visual/estadística, no una lectura humana del tablero.

**Validación por mutación**: 11 mutantes del oráculo 3 (Guerreros, Minas, Identidad, Spetsnaz) y 8 del libro global (Fatiga por Blindados/Spetsnaz, CIA aérea, PNR, Medios con Minas, Control de la Fortaleza con y sin Señores de la guerra): todos detectados; uno requirió reforzar el oráculo (Guerreros sin respetar la elección de Determinación rusa).

**Resultados**: 20 000 combates (+8 000 en un área SSR con insurgentes en Irán), 6 000 Ginebras, 5 800 cartas, 6 000 movimientos, 300 partidas aleatorias y 90 de IA: 0 discrepancias. Regresión: cov 121/121, test, rules_test, undo, save y determinismo OK.

**Límites que siguen**: el mapa se verifica contra la imagen con una medida estadística, sin revisar cada borde a ojo; la lectura de «Determinación rusa al inicio de Ginebra» y la de que un combate abandonado no está «resuelto» para La identidad afgana son interpretaciones; el libro global usa Ginebra como punto de resincronización; no hay pruebas en un iPhone real.


## Auditoría frase a frase 2–10 (2026-12-14)

Se releyó el reglamento 2026 (secciones 2.2–10.0, sin la 11) con extracción limpia por columnas y se contrastó cada frase con el motor, los 121 tests por frase (cov/) y los oráculos independientes.

- **Resultado**: 0 incumplimientos nuevos del motor. Se confirmó el sticker de 2.1 (Artillería capturada Mov 3 / Fuego 2), que Rumores cuentan como Blindados/Lashkar para el movimiento (3.1.1, 7.2: el límite «Rumores neutros» ya no existe), la prohibición de adyacencia entre Irán, Pakistán y SSR (2.3.2, 7.0), el control de Ciudades/Pueblos (3.2), la jerarquía de bajas y retiradas (8.6.1–8.6.2), la sustitución por Artillería capturada (8.6.4), la reposición de mano con Rumores sin carta extra y el doble Ginebra (8.6.5, 10.0).
- **Oráculo nuevo – conservación de cartas** (audit_oracles3.js): en cada decisión comprueba, por jugador, que el recuento de cartas por clase (mano, mazo, descarte, descarte de combate, caja, reserva estratégica) es constante y que no hay cartas duplicadas. Excepciones documentadas: cambio de carta estratégica (6.1.2; se comprueba que el total se mantiene), selección intermedia de Ginebra (10.0 paso 7) y los pasos de preparación. Mutante «la carta retirada al cambiar desaparece» detectado (200 avisos).
- **Pruebas**: 60 partidas IA 0 avisos, 100 aleatorias 0, 3 000 combates sintéticos 0, 1 500 Ginebras 0; cov 121/121, test, rules_test, deshacer 30/30, guardar/cargar 25/25, datos y mapa OK.
- **Límites que siguen**: el mapa se verifica estadísticamente contra la imagen; la lectura de «Determinación rusa al inicio de Ginebra» y la de que un combate abandonado no está «resuelto» para La identidad afgana son interpretaciones; el libro global usa Ginebra como resincronización; no hay pruebas en un iPhone real.

## Revisión visual del mapa (2026-12-14)
Las 146 aristas se superpusieron sobre el tablero impreso (colores por tipo, solo en el contacto real entre polígonos) y se revisaron a ojo en cinco de los seis cuadrantes del tablero (el sexto es la zona de cajas sin mapa). Sin discrepancias: las autopistas coinciden con los cruces de carretera, las fronteras difíciles con la línea marrón gruesa, las locales con la fina (incluidas las de Irán/Pakistán, que son finas) y las 4 infranqueables con la frontera de Irán/Pakistán/URSS. Límite: revisión a escala reducida, no cada borde ampliado.

## Segundo oráculo independiente: «la IA no hace trampas» (2026-12-14)
`audit_info.js` no comprueba reglas sino **información**. Ante cada decisión de la IA calcula sus puntuaciones (a priori y rasgos) con el estado real y con un estado en el que se ha alterado todo lo que el reglamento oculta a su bando: contenido de la mano y orden del mazo del rival, orden de su propio mazo, y tipo y orientación de los bloques rivales no comprometidos (siempre erguidos, 2.1/8.0). Si cambian, la IA está usando información que no tiene.
- **2 trampas reales encontradas y corregidas** (src/07_ai.js): (1) Desafío de lealtad (8.4): la IA miraba si el rival tenía en la mano una carta para responder; ahora usa una probabilidad hipergeométrica con información pública (composición fija del mazo, descartes/jugadas/retiradas públicas, tamaños de mano y mazo). (2) Reconciliación Nacional: la IA elegía el área según hubiera suníes y chiíes (tipos ocultos); ahora solo usa el número de bloques, que es público.
- **Resultado tras corregir**: 0 filtraciones en 40 + 30 partidas (≈80 000 decisiones comprobadas, alternando easy/medium/hard). Mutantes de validación (volver a mirar la mano, tipos en la reconciliación, tipos rivales adyacentes en retiradas, tope del mazo propio): los 4 detectados.
- **Regresión**: 121/121 tests por frase, reglas, deshacer, guardar/cargar y 160 partidas de los oráculos de reglas con 0 avisos. Los pesos entrenados siguen valiendo (solo cambian dos a priori).
- **Límite**: se prueban las puntuaciones de la IA, no la memoria (la IA no recuerda bloques revelados antes; eso la hace algo más débil que un humano atento, pero nunca tramposa).

### Pasada completa del segundo oráculo (2026-12-14)
Se amplió `audit_info.js` con la reserva del rival (qué bloques hay fuera del tablero) y se ejecutó con 340 partidas IA contra IA (≈395 000 decisiones, easy/medium/hard, semillas 1000, 5000 y 9000): 0 filtraciones de información oculta. Mutante de la reserva rival detectado (30 avisos).

## Tercer oráculo independiente: robustez, vivacidad y determinismo (2026-12-14)
`audit_robust.js` juega con políticas adversarias (primera opción, última, aleatoria, pasiva, agresiva y derrochadora) y comprueba, sin usar reglas ni información oculta: ninguna excepción ni decisión vacía o inválida, etiquetas bien formadas, invariantes de estado (inv.js) al final de cada turno, fin de partida válido con pistas en rango, y **determinismo** (misma semilla y política ⇒ mismo rastro y mismo final; se repite 1 de cada 4 semillas).
- **Resultado**: 1 440 partidas (≈2,9 millones de decisiones, ≈660 000 turnos): 0 excepciones, 0 bloqueos, 0 invariantes rotas, 0 fallos de determinismo.
- **Hallazgo no-fallo**: las políticas «última» y «agresiva» producen un estancamiento *voluntario* legal (ambos jugadores eligen siempre un turno Urgente con la mano vacía y no hacen Reabastecimiento); el reglamento no obliga a nadie a reabastecerse, y el oráculo lo distingue de un bloqueo real (hay siempre una salida disponible). Informativo: las etiquetas de «Elegir bloque a activar» pueden repetirse cuando hay varios bloques iguales en un área (la interfaz 3D los distingue).
- **Validación por mutación**: un `Math.random` en un reparto (determinismo) → 10 avisos; Soviéticos eliminados a la reserva en vez de a «eliminados» → 62 avisos. Un tercer mutante (orientación de bloques insurgentes dentro de la reserva) no es observable por el jugador y se descartó como equivalente.

## Cuarto oráculo independiente: victoria, marcadores y Ginebra 2–4 (`audit_victory.js`)
Modelo propio (sin código del motor) de control de áreas (3.2), de la ruta de autopista (grafo de fronteras Autopista) y de las condiciones de 4.0 y 10.0.
- **A. Ginebra (6000 casos aleatorios)**: recalcula Control (+4/−1 según ruta conectada y ciudades soviéticas), Fatiga (ciudades insurgentes + 1 si alguna SSR), contador, desempate (empate = ambos pierden), 7.ª Ginebra y Determinación rusa (admitiendo ambas posiciones del orden respecto al paso 1).
- **B. Partidas completas (60, IA y aleatorias, escenarios estándar/introductorio/medias res)**: en cada decisión no puede cumplirse una victoria automática sin que haya terminado la partida; cada final está justificado por el estado real; marcadores siempre en rango.
- **C. Instantáneas (400 tableros)**: Kabul insurgente / sin bloques insurgentes ⇒ fin y ganador correctos.
- Mutaciones detectadas: +4→+3, −1→0, SSR sin fatiga, empate gana S, Ginebra 6, Fatiga 10, Kabul ignorado, ganador «sin insurgentes» cambiado, Determinación rusa ×2.

**Fallos reales corregidos**
1. `highway_path` (áreas de autopista) incluía z17 y Zaranj (la ruta no las cruza) y omitía SSR Tayika → afectaba a «áreas afganas no autopista» (colocación inicial 4 y reacción Señores de la guerra). Corregido y añadida comprobación en `audit_datos.js`.
2. Determinación rusa: el motor sumaba +1 por cada carta en la mesa; el reglamento (10.0) y la carta dicen +1 si está en juego. Ahora +1 una sola vez.
3. Victoria insurgente por Kabul: tras resolverse un combate perdido en Kabul se pedía aún una decisión (robo de cartas) antes de acabar; 4.0 exige fin «tan pronto como» se cumple. Ahora se comprueba al cerrar el combate.

**Falsos positivos del oráculo** (ajustados): decisiones de preparación (aún sin insurgentes), tope de marcadores al terminar la partida durante el paso.
**Sin verificar**: la interpretación de si la Determinación rusa se comprueba antes o después del paso 1 (el motor la comprueba antes; el oráculo admite ambas, sin diferencia práctica detectada en los casos que acaban distinto salvo bordes).

## Quinto oráculo independiente: preparación y conservación de componentes (`audit_setup.js`)
Modelo propio escrito desde 5.0–5.2, 2.0 (115 cartas, 63 bloques) y el Playbook (handicap, Escenario introductorio, In Medias Res). Ejecuta `setup()` con decisiones aleatorias de ambos bandos (800 preparaciones: estándar con handicap, introductorio e In Medias Res) y compara el estado completo: marcadores, cartas por tipo (33/31 estándar, pares y copias estratégicas, 2 copias por tipo entre mazo/disponibles/retiradas), manos y mazos, bloques por zona y orientación (SSR, HQ, Ciudades, 3 bloques insurgentes en áreas afganas fuera de la autopista derivadas de las fronteras, Irán/Baluchistán, Pueblos…). Después juega partidas completas con IA y comprueba cada 60 decisiones la **conservación**: cada carta y cada bloque existe exactamente una vez y en un único sitio.
- Mutaciones detectadas: mano 7, 3 bloques por SSR, DRAF sin desordenar, KHAD ×2, copia doble de la carta inicial insurgente, autopista permitida, Ginebra 3, retirar 3/1 en lugar de 4/2, 3 pares disponibles, Devastación repetida.

**Fallos reales corregidos**
1. In Medias Res, paso vii: el motor colocaba 2 Devastaciones tras *cada* ronda de los pasos v–vi (6–7 contadores). El Playbook dice colocar 2 y *repetir los pasos v–vi*, no el vii: ahora se colocan 2, una sola vez.
2. In Medias Res, manos: «si tienen menos de 6 (7) cartas, **pueden** robar hasta 6 (7)». El motor obligaba a robar; ahora es decisión del jugador (nuevo popup «¿Cuántas cartas robas…?», por defecto robar todas).
**Falsos positivos del oráculo** (ajustados): tamaño de mazo tras el descarte inicial, cartas retiradas (4, no 6) y Pueblo cuyo trío no admite bloque desordenable (Fortaleza/Rumores).
**Sin verificar**: el contenido exacto de las cartas estándar por tipo (33/31) se toma de la lista de componentes; el orden concreto de colocación aleatoria no se puede comprobar (sólo su validez).

## Sexto oráculo independiente: secuencia de juego y turno de estrategia (`audit_turns.js`)
Modelo propio de 6.0, 6.1, 6.1.1 y 6.1.2 y del texto impreso de las cartas (ACCIÓN frente a sólo REACCIÓN). En 200 partidas (IA y aleatorias; estándar, introductorio, In Medias Res; ~18 000 turnos) comprueba: orden de turnos (empiezan los soviéticos, alternan), tipos de turno ofrecidos (Reabastecimiento nunca dos veces seguidas ni con bloqueo de carta; el bloqueo sólo nace de Corazones y mentes / El León A y dura un turno; estrategia sólo con cartas estratégicas; activación siempre), cartas jugables como ACCIÓN (las de sólo reacción —Minas, CIA, Medios, Identidad— nunca) y la contabilidad exacta del turno de estrategia (jugar → descarte; retirar → caja, la nueva carta sale del fondo disponible y entra en el descarte, el descarte crece exactamente en 1).
- Mutaciones detectadas: regla antigua de Reabastecimiento, bloqueo permanente, bloqueo ignorado, estrategia siempre ofrecida, Minas jugable como acción, carta nueva perdida, carta retirada que no va a la caja.
**Fallo real corregido**: el Reabastecimiento que se toma dentro de un turno de estrategia (Determinación rusa, 1.ª acción) no contaba como «turno de Reabastecimiento»: el Soviético podía Reabastecerse en el turno siguiente (6.1.1: nunca dos seguidos). Ahora el marcador queda «usado» si hubo cualquier Reabastecimiento durante el turno.
**Falsos positivos del oráculo** (ajustados): robo de otra copia durante el Reabastecimiento de la Determinación rusa; bloqueos reactivados antes de consumir el anterior.
**Aclaración**: el texto impreso de la Determinación rusa dice «al inicio de las próximas Conversaciones de Ginebra, +1 Control» (una vez): resuelve la duda anterior —el motor la comprueba antes del paso 1— y confirma el +1 único.

## Séptimo oráculo independiente: calidad y autoaprendizaje de la IA (`audit_ai.js`)
Método estadístico, sin reglas: torneos y registro de decisiones (120 partidas por duelo, ambos bandos, intervalos de Wilson al 95 %).
- **Niveles** (victorias del primero entre decisivas): Difícil–Fácil 107-10 (IC 0,85–0,95); Difícil–Medio 74-39 (IC 0,56–0,74); Medio–Fácil 108-5 (IC 0,90–0,98). Orden correcto y significativo.
- **Aprendizaje**: cerebro entrenado frente a sin entrenar (Difícil, ambos bandos): 75-20 (IC 0,70–0,86).
- **Decisiones opcionales**: ninguna se toma «siempre igual» (0 decisiones degeneradas entre las no forzadas observadas ≥150 veces).
**Hallazgos honestos (no corregidos)**
1. **Los soviéticos de la IA son débiles**: Difícil vs Difícil, los soviéticos ganan ≈18 % (27/150); con cerebro sin entrenar ≈5 %. Gana el insurgente sobre todo por Fatiga 9, Kabul o la 7.ª Ginebra. No hay fallo de reglas detectado; es limitación de la política aprendida (y quizá de equilibrio frente a una IA).
2. **Reentrenamiento probado y descartado**: 12 000 partidas de currículo (6 000 por bando) hicieron al insurgente mucho más fuerte (el soviético antiguo gana 0-1 de 200) y deshicieron el orden Difícil > Medio en el lado insurgente, sin mejorar al soviético (≈1 % de victorias). Se conservan los pesos actuales, que cumplen el orden de niveles.
3. `weights.json` no contiene los contadores `#n:` (fue entrenado con una versión anterior): el conocimiento previo no se desvanece con el aprendizaje. Sólo se arreglaría reentrenando; con los pesos nuevos habría que revalidar niveles.
4. Cobertura: ≈55 % (S) y ≈49 % (I) de las características consultadas tienen peso aprendido; el resto cae en el conocimiento previo.

## Octavo oráculo independiente: efectos de las cartas de estrategia (`audit_cards.js`)
Modelo propio (con su propio cálculo de Control) del texto impreso de cada carta de ACCIÓN: Ataques aéreos, EBP, Normativo (A y B), Corazones y Mentes, Determinación rusa (tabla y reabastecimiento), Reconciliación Nacional, Spetsnaz, Señores de la guerra, León de Panjshir (a/b), Campos iraníes y Pakistán. Sobre ≈3000 tableros aleatorios por tanda, ejecuta cada carta con agentes aleatorios que registran los conjuntos de opciones y compara opciones y estado completo antes/después (bloques, orientaciones, Devastación, Fatiga, Control, manos, no-reabastecer, no-entrar).
- Mutaciones detectadas (9 de 9 tras endurecer la comprobación de fatiga de Reconciliación): ataques sin devastación, Pakistán sin +D, León con máximo, Normativo desordena Rumores, Corazones en ciudades no soviéticas, EBP elimina fortificados, Corazones sin no-reabastecer, Reconciliación sin fatiga, Ataques sólo a insurgentes.
**Fallos reales corregidos**
1. Normativo (A): podía desordenar bloques sin orientación «desordenada» (Rumores), dejándolos en una orientación inválida.
2. Spetsnaz: debe retirarse *antes* de calcular destinos; podía recolocarse en un Pueblo que sólo él ocupaba y que deja de ser insurgente al irse.
3. Señores de la guerra: la carta permite eliminar «un bloque insurgente no Rumores», incluida Artillería capturada; el motor la excluía.
**Falso positivo del oráculo ajustado**: la comprobación de fatiga de Reconciliación era laxa (aceptaba cualquier valor tras bajas); ahora es estricta.
**Límites incluidos dentro del propio oráculo (`F.limites`)**: Corazones y Mentes «puedes» (carta) frente a «Coloca» (reglamento p. 24) ⇒ se exige obligatorio; Spetsnaz con o sin HQ; disfraz de orientación de Rumores/Fortaleza no modelado (se comprueba que EBP/Normativo los tratan sin orientación).

## Noveno oráculo: fugas de información en el registro (`audit_logleak.js`)
Partidas IA vs IA completas; cada línea del registro se lee desde el punto de vista de cada bando con el mismo filtro de la interfaz (`pub/own`) y no puede nombrar el tipo de un bloque rival no revelado.
**Fallos reales corregidos**: «Bloque insurgente colocado con la Fortaleza» y la Artillería capturada revelaban el tipo/lugar de forma indebida; ahora el texto público es genérico. Permitidas y documentadas dentro del oráculo (públicas por reglamento): jugar Spetsnaz, DRAF desordenados y «no hay DRAF adyacentes».

## Décimo oráculo independiente: cartas de reacción (`audit_react.js`)
Modelo propio, escrito desde la lista de 9.2 y el texto impreso de cada carta, de *cuándo* se ofrece cada reacción (ni antes ni sin tener la carta) y de su efecto exacto: Minas terrestres (inicio del combate, sólo defensor soviético) y Medios occidentales en respuesta; CIA contra Ataques aéreos, Patrullas fronterizas (acción y reacción) y Puente/Transporte aéreo (+1 Fatiga por jugarla, +1 por Infantería/Blindados/Spetsnaz eliminado); Medios contra Fuego normativo con Devastación y contra arrollamiento soviético; La identidad afgana contra Corazones y mentes y tras el combate; Determinación rusa contra Guerreros de Dios; Guerreros de Dios (acción y reacción); Señores de la guerra (reacción, áreas insurgentes no Autopista); Spetsnaz (reacción); Patrullas fronterizas (reacción). ≈5 700 casos por tanda en tableros y manos aleatorios.
- Mutaciones detectadas (9 de 9): CIA aérea sin +1 Fatiga, Medios +2, Guerreros sin Impacto, Spetsnaz en áreas insurgentes, Señores en Autopista, Identidad con bloques desordenados, Minas sin descartar, Patrullas que no eliminan, Guerreros mirando sólo un área adyacente.
**Fallo real corregido**: Guerreros de Dios (acción): el soviético debe eliminar «1 DRAF de un área adyacente», pero el motor agrupaba los DRAF por tipo y orientación sin distinguir el área, por lo que no podía elegir de cuál. Ahora se ofrece un DRAF por área y orientación.
**Falsos positivos del oráculo ajustados**: tras Minas con 0 insurgentes el combate termina pidiendo el robo de cartas (8.x), no el compromiso; Fuego normativo B puede descartar los Medios sin que se jueguen.
**Límites incluidos en el propio oráculo (`F.limites`)**: Fortaleza como objetivo de Guerreros (es un bloque no Rumores); Rumores y Fortaleza sólo tienen una orientación; Medios sólo contra arrollamiento soviético.

## Undécimo oráculo: el juego ENTREGADO frente al motor auditado (`audit_build.py`, `audit_build_node.js`, `audit_build_agent.js`)
Todos los oráculos anteriores auditan el motor de `src/`; este comprueba que lo que realmente se entrega (HTML minificado con esbuild) se comporta igual. Las mismas 150 partidas (semillas 1–150; escenarios estándar, introductorio e In Medias Res; handicap en una de cada cinco; política aleatoria determinista con sesgo hacia cartas y reacciones) se ejecutan con el motor de Node y con la clase `Game` que lleva dentro cada HTML en un Chrome real, y se comparan resultado, turnos, Fatiga, Control, número y tipo de decisiones y la huella del registro completo.
- Resultado: 0 diferencias en `BearTrap_offline.html`, `BearTrap_max.html` y la compilación de pruebas, y 0 errores de página.
- Mutaciones: 3 de 3 efectivas detectadas (bajas soviéticas sin Fatiga, iniciativa en empate, turno de estrategia); la cuarta era un mutante equivalente (sin efecto).
**Límite incluido en el propio oráculo**: 8 tipos de decisión (`art_lash`, `cia_elim`, `react_cia`, `react_identity`, `react_media`, `react_warlords`, `warlord_place`, `warriors_target`) no aparecen en estas partidas aleatorias; el oráculo exige que cada tipo no visto esté asignado a la auditoría que lo verifica (`audit_react.js`, `audit_play.js`, `audit_oracles3.js`) y falla si aparece uno nuevo sin asignar.

## Duodécimo oráculo independiente: transiciones atómicas (`audit_trans.js`)
Los demás oráculos miran el estado al final de una acción o de un turno; éste vigila **cada cambio elemental**: cada vez que un bloque cambia de lugar o de orientación (interceptados en `moveBlock` y en la propiedad `orient` de cada bloque) y **cada frontera de decisión o notificación**, con un modelo propio de lo que el reglamento permite en cualquier instante: lugares legales por bando y tipo (soviéticos nunca en Irán/Pakistán, insurgentes nunca en el HQ, DRAF nunca en la URSS, Fortaleza nunca en una Ciudad, Spetsnaz sólo en el mapa o «aparte»), orientaciones válidas del tipo en toda asignación, destino de los eliminados (Infantería/Blindados/Spetsnaz a «eliminados», DRAF a reserva, bloques insurgentes a reserva), conservación e indexación de los 63 bloques, marcadores en 0–9, victoria automática «tan pronto como» (Kabul, sin insurgentes, Fatiga/Control 9) y convivencia de bandos sólo con combate pendiente o en áreas URSS. Partidas con política aleatoria e IA, escenarios estándar/introductorio/In Medias Res, con handicap y con reparto extra de cartas de acción y reacción para alcanzar todas.
- Resultado final: 0 incidencias en 120 + 60 + 100 partidas (≈ 15 000 transiciones y ≈ 108 000 fronteras por tanda).
- Mutaciones detectadas (6 de 6): eliminados a la reserva equivocada (soviético, DRAF, insurgente), Rumores desordenados por Fuego normativo, y la victoria de Kabul sin comprobar.
**Fallo real corregido**: si un grupo insurgente entraba en Kabul sin soviéticos, el motor sólo comprobaba la victoria al terminar toda la activación (el grupo podía seguir moviéndose o la partida seguir). Ahora se comprueba en cuanto el grupo llega (sin enemigos en el área; si los hay, primero el combate/arrollamiento). Era el aviso de `audit_victory.js` («Insurgentes controlan Kabul sin fin de partida») que arrastrábamos como anterior y sin investigar: ya da 0.
**Otro fallo real corregido** (regresión del oráculo 8 con otras semillas): Señores de la guerra sin Artillería en reserva ofrecía retirar un bloque que no era Artillería y fallaba al no haber qué colocar; ahora sólo se ofrece retirar Artillería.
**Oráculos anteriores actualizados**: `audit_oracles2.js` (Fuego normativo no puede desordenar Rumores; Spetsnaz se retira antes de calcular destinos; Señores admite quitar Artillería) y `audit_play.js` (Determinación rusa da +1 una sola vez, no por copia) — eran expectativas anteriores a los arreglos del octavo oráculo.
**Límites incluidos en el propio oráculo (`F.limites`)**: colocación inicial vigilada desde la primera decisión de partida; la Fortaleza sólo se prohíbe en Ciudades en cualquier instante (la regla «no Autopista» rige en la preparación y en la reacción de Señores, que verifican `audit_setup.js` y `audit_react.js`); el arrollamiento notifica antes de eliminar a los arrollados.

## Decimotercer oráculo independiente: no interferencia en la interfaz 3D (`audit_ui.py`)
Los oráculos 4 y 9 comprueban que la IA y el registro no filtran información; éste comprueba la **pantalla**. Con el HTML entregado en un Chrome real, toma estados de partida reales (muchas semillas y puntos de corte, escenarios estándar/introductorio/In Medias Res), dibuja el tablero con la propia escena 3D del juego desde el punto de vista de cada bando y luego perturba lo que ese bando no debe saber de los bloques rivales no revelados —**tipo, orientación y hasta el número de identificación interno**, que va correlacionado con el tipo— y vuelve a dibujar. Todo lo visible (posición de cada ficha por orden de llegada, cara y adhesivo visibles, textura, rotación, color y pilas ×N) debe ser idéntico.
- Resultado: 0 fugas en ≈ 230 estados × 3 perturbaciones × 2 bandos (≈ 6 000 fichas rivales ocultas observadas) en `BearTrap_offline.html` y `BearTrap_max.html`; control positivo (lo revelado sí se enseña) 6/6.
- Mutaciones detectadas (3 de 3): fichas rivales boca arriba, desplazamiento según el tipo, y la fuga real que se describe abajo.
**Fallo real corregido**: la escena colocaba las fichas de un área ordenadas por su número de identificación, que va correlacionado con el tipo de bloque (se numeran por tipo). En una pila rival oculta, qué ficha quedaba visible encima y en qué hueco aparecía una ficha recién llegada delataba el orden relativo de tipos (p. ej. Lashkar antes que muyahidín). Ahora se ordenan por orden de llegada al área, que es público.
**Límite incluido en el propio oráculo**: la información fuera de la escena 3D (mano y mazo del rival, registro, ventanas) la verifican `audit_info.js`, `audit_logleak.js`, `audit_react.js` y `audit_cards.js`.
