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

## Oráculo 14 — no interferencia en el DOM real (`audit_dom.py`)
Método distinto de los anteriores: con el HTML entregado en Chrome y como cada bando humano (S e I), se vuelcan estados reales de partida en el juego vivo y se abren las ventanas REALES de la interfaz (HUD, mano, «Mi mano», Historial con sus filtros, Cajas de reserva y la inspección por doble toque de cada área). Se guarda su HTML, se perturba lo que ese bando no debe saber y se repite: debe ser idéntico.
- Perturbaciones del rival: tipo, orientación e identificador de bloques ocultos; identidad de las cartas de su mano y de su mazo; texto privado de las entradas de registro que tienen versión pública.
- Controles positivos (deben CAMBIAR el HTML): mano propia, bloques propios y texto público del registro. Control de estabilidad: dos volcados del mismo estado son iguales.
- Resultado: 414 perturbaciones en `BearTrap.html` y 156 en `BearTrap_max.html`, 0 fugas, 0 errores de página; controles positivos 100 %.
- Mutación (HTML entregado roto a propósito): registro que enseña el texto privado, bloque siempre visible, mano del rival en «Mi mano»: 3/3 detectadas.
- Límites (incluidos en la salida del oráculo): no prueba la ventana de elección entre varias fichas (usa la misma función de visibilidad que la inspección), ni los textos del tutorial; la semántica del texto del registro la cubre `audit_logleak.js`.

## Oráculo 15 — ramificación exhaustiva de opciones (`audit_branch.js`)
Método distinto: los demás oráculos juegan una línea por partida; éste elige puntos de decisión al azar y juega HASTA EL FINAL todas y cada una de las opciones que el motor ofrece en ellos (ramas reproducidas desde la semilla con las mismas decisiones previas).
- Exige por rama: (1) fidelidad del prefijo (si no, el motor no es determinista), (2) ninguna opción ofrecida lleva a excepción, bucle ni estado corrupto, (3) conservación de bloques por bando y tipo (y el mismo censo en todas las partidas), (4) rangos de Fatiga/Control 0..9, (5) final coherente con un modelo propio (Fatiga 9, Control 9, Kabul, sin insurgentes, 7.ª Ginebra), (6) la misma rama dos veces da el mismo resultado y registro.
- **Fallo real hallado y corregido:** al terminar la partida por Control o Fatiga, el marcador podía pasar de 9 (p. ej. Control 12/9 si un efecto sumaba +4 desde 8). Ahora los marcadores se detienen en 9 (`adjFatigue`/`adjControl`); `audit_victory.js` tenía la expectativa antigua y se actualizó.
- Resultado: 974 ramas en 30 partidas (más 402 en otras 10), 24 tipos de decisión distintos, 0 incidencias. Mutación (bloque perdido, ganador cambiado, estado corrupto): 3/3 detectadas.
- Límites (incluidos en la salida): sólo se ramifican decisiones de una elección (no las de selección múltiple); la cola de cada rama es aleatoria (anchura exhaustiva, profundidad muestreada).

## Oráculo 16 — ramificación exhaustiva, variante 2 (`audit_branch2.js`)
Mismo marco que el oráculo 15 con dos diferencias: (a) ramifica también las decisiones de SELECCIÓN MÚLTIPLE (mínimo, máximo, extremos y 8 subconjuntos al azar por punto) y (b) en las ramas pares la cola la juega la IA real del juego (AIAgent, niveles fácil/medio/difícil según la semilla), que alcanza finales que una política aleatoria casi nunca alcanza. Exige lo mismo: prefijo fiel, sin excepción ni bucle, conservación de bloques, rangos, final coherente con un modelo propio y determinismo de cada rama.
- Resultado: 995 ramas en 30 partidas y otras en 25 partidas más (semillas 400 y 700), 19 tipos de decisión (incluida «multi»), 0 incidencias, sin cambios en el motor. Mutación (bloque perdido, marcador corrupto, ganador cambiado): 3/3 detectadas.
- Límites (en la salida del oráculo): hasta 12 subconjuntos por punto de selección múltiple, no todos; la IA juega las decisiones de una elección, y las de selección múltiple de la cola siguen siendo aleatorias.

## Oráculo 17 — equivalencia metamórfica de guardar/cargar y deshacer (`audit_meta.js`)
Método distinto: una propiedad que cualquier implementación correcta debe cumplir. Con una política que es función pura del estado visible (semilla, líneas del registro, tipo y nº de opciones), (a) guardar en un punto cualquiera, cargar en un juego nuevo y seguir hasta el final, y (b) deshacer una decisión propia en un punto cualquiera y seguir hasta el final deben dar EXACTAMENTE la misma partida que la línea continua: mismo registro, ganador, turno y estado final completo (bloques, orientaciones, manos, mazos, descartes, marcadores, pendientes).
- Resultado: 100 partidas (semillas 1, 100 y 900), 400+ puntos de guardado y 400+ de deshacer, todos idénticos a la línea continua; 0 incidencias, sin cambios en el motor. Mutación (carta guardada corrompida, deshacer que no restaura las manos, marcador alterado tras cargar): 3/3 detectadas. Un cuarto mutante (deshacer sin restaurar el azar) es equivalente por diseño: deshacer sólo se permite si no hubo azar desde el punto.
- Límites (en la salida): sólo bando soviético con cinta de deshacer; hasta 4 puntos de cada tipo por partida; los puntos de deshacer bloqueados por azar o decisión del rival (regla de diseño) se cuentan aparte y no se prueban.

## Oráculo 18 — equidad del azar (`audit_azar.js`)
Método distinto: estadística sobre el azar, sin reglas de movimiento. Todo lo que el reglamento deja «al azar» o «barajado» debe ser uniforme (χ² con aproximación de Wilson-Hilferty; se marca z > 4 y cualquier resultado imposible).
- Generador: uniformidad en 64 casillas (2·10⁶ valores), correlación serie lag 1-3, rachas, y primer valor de 200 000 semillas consecutivas (uniformidad y falta de relación con la paridad de la semilla).
- Partidas (3000 por escenario): mano inicial soviética y composición, mano insurgente, carta soviética retirada al azar, 3 cartas insurgentes de la caja, reparto 9 Inf/5 Blind/1 Rumores en las casillas de la URSS, las 6 permutaciones de los bloques del escenario introductorio, tipo del muyahidín aleatorio. Incluye comprobación de resultados imposibles.
- Resultado: 19 tests, z máximo 2,04, 0 incidencias, sin cambios en el motor. Mutación (generador sesgado, generador grosero de 8 valores): 2/2 detectadas.
- Límites (en la salida): el barajado de Ginebra usa la misma función `shuffle` verificada en el reparto; las cartas robadas salen del orden del mazo ya barajado (se deduce de la uniformidad de las posiciones 0..7); riesgo residual de falso positivo con z>4 (<10⁻³ en conjunto).

## Oráculo 19 — rendimiento, viveza y memoria (`audit_perf.js`)
Método distinto: no mira reglas sino que el juego sea jugable en iPhone/iPad. Con la IA real en los 3 niveles mide: P1 latencia de cada decisión por tipo (topes: p99 < 60 ms, máximo < 600 ms en Node, con margen para móviles), P2 duración y nº de decisiones por partida, P3 tamaño del registro, de la foto de estado (para deshacer/guardar) y su tiempo, P4 memoria (montón tras recolectar basura, sin crecimiento entre bloques de partidas) y P5 viveza (toda partida termina con ganador o empate en un nº de turnos razonable).
- Resultado (180 partidas): decisión más lenta 8 ms; partida completa ≤ 107 ms; ≤ 1763 decisiones; registro ≤ 611 líneas; foto de estado ≤ 9 KB y 1 ms; montón estable (7,7 → 9 MB); todas terminan (≤ 116 turnos). 0 incidencias, sin cambios en el motor. Mutación (decisión lenta, fuga de memoria, registro desmesurado): 3/3 detectadas.
- Límites (en la salida): tiempos de Node en este equipo, no del móvil; no mide dibujo 3D ni DOM (lo vigilan `ui_test.py` y las pruebas de navegador); memoria sin texturas ni modelos.

## Oráculo 20 — cobertura estructural real del motor (`audit_cobertura.js` + `audit_dirigidas.js`)
Método distinto: todos los oráculos valen lo que el código que ejercitan. Éste ejecuta la batería (22 procesos: tests, oráculos de reglas, cartas, reacciones, transiciones, ramificación, guardar/deshacer, azar, IA…) con el motor cargado como módulo y la cobertura de bloques de V8, une la cobertura de todos y señala cada línea y cada rama del motor (`src/*.js`) que NINGUNA prueba ejecutó. Cada región sin cubrir debe tener su motivo dentro del oráculo; una región nueva sin clasificar es incidencia (código de salida 1).
- **Huecos reales hallados y cubiertos** con `audit_dirigidas.js`: (1) la regla 2.3.5 **Cajas de reserva** (6 cajas: 3 de ciudad sólo para su ciudad y 3 de Ejército; una caja no sirve a dos áreas; un área vacía no usa caja) no la verificaba ningún oráculo → modelo propio contra 4000 operaciones aleatorias; (2) **Puente aéreo/Transporte aéreo** hacia un área con insurgentes (combate pendiente); (3) **Lashkar en Emboscada** con Desafío de lealtad fallido (la pareja 1+2 de Impacto no cuenta al que falla); (4) la IA: aprendizaje REINFORCE (sube/baja la probabilidad de lo elegido, pesos ±4, línea base), recompensa final, decisiones `art_lash`, `warlord_place`, `react_warlords`, `normative_disorder`; (5) guardas (pregunta sin opciones, respuesta inválida, desincronización de deshacer).
- **Código muerto eliminado:** `Game.B()` y `isTownOrDevTown()` no las llamaba nadie. `removeBlock` conserva ramas soviéticas inalcanzables: se vigilan sus llamadores (`audit_dirigidas` C3).
- Resultado: cobertura de líneas del motor 99,88 % (2 líneas sin cubrir) y 10 ramas sin cubrir, todas clasificadas con su motivo (redondeo en coma flotante, salida normal del bucle de turnos, semilla aleatoria por omisión, rama de Spetsnaz «sin destino» inalcanzable —hay más áreas que bloques insurgentes—, ramas inalcanzables de `removeBlock`). Sin cambios de reglas; los tests y la batería pasan. Mutación: con la batería recortada el oráculo marca 65 regiones sin clasificar; 4/4 mutaciones de `audit_dirigidas` detectadas (cajas que valen para cualquier área, caja ocupada aceptada, REINFORCE invertido, Emboscada sin descontar).
- Límites (en la salida): cobertura de ejecución, no de resultado (la comparación con el reglamento la hacen los demás oráculos); no mide `ui/*.js` (lo cubren `ui_test.py` y los oráculos 13-14); depende de las semillas y tamaños de la batería.

## Oráculo 21 — mutación automática del motor (`audit_mutantes.js` + `audit_dirigidas.js` D-T)
Método distinto: en vez de comprobar el motor, comprueba **la propia batería de oráculos**. Inyecta fallos al azar en el código de las reglas (`02_game`, `02b_scen`, `03_turn`, `04_move`, `05_combat`, `06_cards`): cambia `===`↔`!==`, `>`↔`>=`, `<`↔`<=`, `&&`↔`||`, constantes pequeñas y condiciones de `if` negadas. Cada mutante se escribe en una carpeta temporal (`BT_SRC`), se ejecuta la batería rápida (12 procesos) y, si sobrevive, la profunda (16 procesos más: deshacer, guardar, remoto, 800 partidas de cartas/reacciones, ramificación, fuga de información…). Un mutante que sobrevive es o bien equivalente (mismo comportamiento) o un **hueco de verificación**.
- **Primera medición (semilla 2, 90 mutantes, batería rápida): 48,9 % muertos.** Semillas 3 y 4 (60 mutantes, batería profunda): 53,3 % y 61,7 %. La batería tenía agujeros reales aunque cada oráculo pasara limpio.
- **Huecos cerrados** con pruebas dirigidas nuevas (todas pasan con el motor real y cada una mata los mutantes que antes sobrevivían): D permiso de movimiento 7.1 (140 400 combinaciones; antes nadie vigilaba el tramo de 4-6 bloques); E iniciativa y ganador del combate 8.2/8.6 (empates y Señor de la guerra); F Puente aéreo y Transporte aéreo (quién, desde dónde, a dónde, con restricción y enemigos); G desafío de lealtad (KhAD contra Lashkar/muyahidines, Desertores contra DRAF/Infantería, eliminación y desorden resultantes); H retirada (el defensor no vuelve por donde atacó el rival; el DRAF y los insurgentes no se retiran a la URSS, la Infantería soviética sí); I bloques comprometidos del perdedor en otras áreas quedan Desordenados; J `hasMoves`; K Determinación rusa contra Desertores; L/S grupos insurgentes que cruzan frontera internacional (`intlGroups`), Puente aéreo dentro de `moveGroup` (con combate pendiente) y parada del movimiento insurgente tras frontera internacional o SSR→SSR; N cartas del turno 1 (Spetsnaz ×2 y CIA + Campos paquistaníes del introductorio salen de la reserva de SU bando; «Añadir 2×» suma exactamente 2); O ofertas de refuerzo (`rs_place`) y DRAF (`rs_draf`) en 14 partidas aleatorias; P opciones de compromiso en combate (Emboscada, DRAF en ciudad, bloques «Fuego» adyacentes); Q tipos de activación y su coste en cartas; R valor de Impacto por orientación y categorías de bajas; T Desertores retirados por cada Infantería eliminada y renuncia sin robar cartas.
- **Resultado tras las pruebas nuevas:** semilla 3 → 76,7 % (86,8 % sin contar los equivalentes); semilla 4 → 76,7 % (82,1 %). Una semilla nueva (5) se midió antes de las últimas pruebas: 61,7 %, y sus supervivientes alcanzables se cubrieron o clasificaron después. Ningún cambio en el motor (todas las pruebas nuevas pasan con el motor real).
- **Clasificación dentro del oráculo (`EQUIV`, 40 entradas):** cada superviviente conocido está clasificado como `EQUIV:` (mismo comportamiento observable: código desactivado con `&&false`/`||true`, textos del registro, ramas inalcanzables vigiladas por C3, guardas redundantes) o `HUECO:` (comportamiento real que ninguna prueba vigila todavía). El oráculo se niega a arrancar si una entrada ya no coincide con ninguna línea del motor, y termina con error si hay un superviviente sin clasificar.
- **Límites declarados (en la salida y en `EQUIV`):** muestreo de 60-90 mutantes por semilla (no exhaustivo; semillas nuevas pueden mostrar supervivientes sin clasificar, que habrá que cerrar o clasificar); sólo mutación sintáctica de las reglas (no se mutan la IA, el deshacer ni la interfaz); los `HUECO:` listados siguen sin prueba dirigida: reparto de Rumores/Lashkar en pueblos al reforzar, sustitución por Artillería capturada al arrollar, opción «Guerreros de Dios» y «Renunciar/Pasar» en la lista de opciones de cada ronda, bucle de bajas, restricción de movimiento insurgente por `noEnterSov`, activación restringida soviética, Desordenados→Movilizados al activar, paso 5 del refuerzo soviético, preparación de escenario (recuento de DRAF, copias iniciales, tope de pueblos desarrollados) y agrupación de opciones iguales con cartas distintas.
- Uso: `node audit_mutantes.js M semilla salida.json [filtro-de-archivo|0] [profunda]` desde la carpeta de desarrollo (necesita `map.json`).

### Oráculo 21 — segunda ronda (cierre de huecos)
Se cerraron con pruebas dirigidas los huecos marcados: reparto de Rumores y Lashkar al reforzar (pueblos ofrecidos, límite de bloques, colocación real o «No colocar»); Artillería capturada (sólo con Lashkar en el área y Artillería en la reserva; el Lashkar vuelve a la reserva y la Artillería queda Desordenada); «Guerreros de Dios» (carta + muyahidín comprometido) y «Spetsnaz» (carta, sólo soviéticos, destinos y colocación en Emboscada); «Renunciar» sólo para el atacante en la primera ronda y «Pasar» en el resto; los insurgentes no entran en áreas soviéticas (`noEnterSov`); activación restringida de Reconciliación Nacional; áreas por activación (1/3/6); `commitBlock` (DRAF de ciudad, Guerreros, Lashkar en Emboscada 1-2-1-2); Guerreros perdedores eliminados; 2×cartas del turno 1 de ambos bandos y escenario introductorio (exactamente 2 Spetsnaz y 1 CIA + 1 Campos paquistaníes); fin del combate (Desertores retirados, sin robo al renunciar o sin cartas ni bajas); `ask` con una sola opción; HQ siempre soviético; `markContact`; «Detener» sólo tras el primer paso.
Mediciones con semillas nuevas (60 mutantes, batería profunda): semilla 6 → 75 %, semilla 7 → 66,7 % → 75 %, semilla 8 → 73,3 %. Los supervivientes alcanzables se cubrieron o se clasificaron en `EQUIV` (50 entradas, `EQUIV:` equivalentes y `HUECO:` límites declarados). Las semillas siguientes pueden mostrar más supervivientes sin clasificar; el oráculo termina con error si los hay.

## Oráculo 22 — índice frase a frase del reglamento contra las pruebas (2026-12-23)

**Qué es.** Un índice automático y verificable: `reglas/reglas_indice.json` lista las 516 frases del reglamento (págs. 1–16, sin el solitario) con su huella, sección y página, y las clasifica en *cubierta* (nombra las pruebas que la vigilan), *no normativa* (ejemplos, notas de diseño, componentes, pies de página) o *hueco* (normativa sin prueba). `node audit_indice_reglas.js` lo comprueba sin intervención humana:
- toda frase tiene estado y toda «cubierta» nombra al menos una prueba;
- cada prueba de `cov/` citada **existe y pasa** (124 pruebas); cada comprobación dirigida (`audit_dirigidas.js`) o oráculo (`audit_victory.js`, `audit_logleak.js`) citado existe;
- el reglamento no ha cambiado: se vuelve a extraer del PDF con `reglas/extraer.py` (PyMuPDF, por columnas) y se compara frase a frase por huella; una frase nueva o distinta aparece **sin clasificar** y da error (código 1);
- autoprueba: se estropea una copia del índice de 8 formas (sin estado, sin pruebas, prueba inexistente, dirigida inexistente, frase borrada, huella cambiada, prueba que falla, hueco sin nota) y cada una debe detectarse.

**Resultado.** 516 frases: 340 normativas, todas cubiertas (0 huecos), 176 no normativas; 107 de las 124 pruebas de `cov/` están ancladas a alguna frase (las 17 restantes verifican texto de las cartas del *Playbook*, no del reglamento). Por sección: 2.0 → 43, 3.0 → 16, 4.0 → 10, 5.0 → 24, 6.0 → 36, 7.0 → 32, 8.0 → 151, 9.0 → 9, 10.0 → 19 frases cubiertas.

**Huecos reales encontrados y cerrados al construirlo** (3 pruebas nuevas en `cov/`, ahora 124): *Campos de entrenamiento iraníes* (2 chiíes en Irán + 1 en Hazarajat), *León del Panjshir* (muyahidín desordenado y las dos opciones) y *el Fortín del señor de la guerra nunca se activa* (3.1.2).

**Límites incluidos en el propio oráculo (`F.limites`).**
- La asignación frase→prueba se hizo leyendo el reglamento frase a frase (juicio humano/IA): el oráculo garantiza que la prueba existe, pasa y no se pierde, no que sea la más estricta posible (eso lo mide la mutación, oráculo 21).
- La clasificación «no normativa» es manual; se lista por sección.
- 241 de las 340 frases cubiertas dependen de una sola comprobación.
- Si el PDF no está disponible (en el repositorio entregado no se incluye por ser material con derechos), se verifican las pruebas citadas pero no que el reglamento siga igual; con `BT_RULEBOOK=ruta.pdf` se activa.
- La numeración antigua de `cov/` (ids de frase de una extracción previa) no se reutiliza: este índice es independiente de ella.

### Oráculo 22 — ampliación (2026-12-23): dudas, prueba propia y prueba visual
- **Dudas para revisión humana (dentro del oráculo)**: `reglas_indice.json` lleva 4 dudas (D1 Determinación rusa antes/después de retirar Rumores en Ginebra; D2 La identidad afgana tras un combate abandonado; D3 borde SSR Uzbek–z07 «difícil» por 0,091 frente a 0,10; D4 el libro global usa Ginebra como resincronización). Cada una nombra su prueba (que debe existir y pasar) y el oráculo las lista como `LÍMITE` con la pregunta para una persona.
- **Prueba propia por frase**: 211 de las 340 frases normativas tienen alguna ancla específica; **129 sólo están vigiladas por pruebas amplias** (citadas por más de 6 frases, p. ej. «Preparación soviética», «Orden de bajas y valores»). Se comprueban, pero sin una prueba dedicada a cada una; los ids salen en el JSON (`paraguas`) y el recuento figura como límite.
- **Prueba visual** (`audit_visual.py`, Chrome headless con ventana real, juego completo hasta el combate): vertical 390×844 → 14 ventanas medidas; horizontal 844×390 → 9 ventanas medidas. 0 elementos fuera de pantalla, 0 textos que se salgan de su caja, sin desbordes horizontales, 0 errores de consola y el arrastre de ventanas funciona (4 de 4 probadas en cada orientación). **Límites**: es un Chrome de escritorio con tamaño de iPhone, no un iPhone real (sin Safari, sin gestos táctiles reales, sin rendimiento 3D real); sólo se midieron las ventanas que aparecen al jugar esos tramos de partida. Bear Trap no usa dados (se resuelve con cartas), así que ese punto no aplica.

## Oráculo 23 — modelo independiente del combate (2026-12-23)
`audit_combate_modelo.js N semilla`: un modelo del combate escrito aparte, sólo con el texto del reglamento (8.2, 8.5, 8.6.1–8.6.3, 3.2, 4.0), recibe el mismo combate que el motor (estado previo y decisiones aleatorias del jugador, que se repiten en el modelo) y compara: ganador y desempate, categorías y parada de las bajas, Rumores revelados, el **conjunto exacto de destinos de retirada** de cada bloque (topes por frontera, no volver al origen del atacante, sin URSS/Irán/Pakistán, control de Ciudades y Pueblos 3.2, DRAF) y la eliminación de quien no puede retirarse, orientaciones finales de perdedor y ganador (Emboscada adyacente → Desordenado), Fatiga y Control, y que el área quede con un solo bando. Con 3 semillas × 1.500 combates (4.500 combates, ~2.000 retiradas, 100+ bloques sin destino): 0 discrepancias.
- **Fallo real encontrado**: al elegir baja, el motor agrupaba los Muyahidín en Emboscada por tipo y orientación, así que el perdedor **no podía elegir** entre uno de valor 2 y otro de valor 3 (comprometido desde una frontera difícil). Corregido (`casualty` agrupa también por valor) y cubierto por una prueba nueva en `cov/` (125 pruebas).
- **Mutación del propio modelo**: 7 mutantes del motor de combate (tope de retirada, categoría de bajas, valor 3 de Emboscada, no volver al origen, URSS, Irán/Pakistán, control enemigo, Fortín que retrocede, etc.); todos detectados salvo 2 equivalentes (`rem<0` en lugar de `rem<=0`, y `canHold` redundante con otras reglas).
- **Límites**: cubre la resolución (8.6), no la fase de compromiso (8.3–8.5 en el orden de rondas, Desafíos de lealtad ni cartas), que ya vigilan las pruebas dirigidas y `audit_victory`; las elecciones del jugador son aleatorias, no óptimas; el modelo comparte con el motor la tabla impresa de Impacto (verificada aparte en `cov`) y el grafo del mapa (verificado en `audit_mapa.py`); no es un segundo motor del juego completo.

### Oráculo 22 — mejora de «prueba propia»
Las pruebas de `cov/` registran ahora las aserciones superadas y el índice puede anclar una frase a una aserción concreta (`prueba#etiqueta`); el oráculo comprueba que esa aserción se ejecuta. Las frases de 8.5–8.6.3 se anclan además al modelo del oráculo 23. Frases con ancla propia: 247 de 340 (antes 211); quedan 93 sólo con pruebas amplias (sobre todo 8.1–8.4).

## Oráculo 22 — cierre de frases con prueba propia (2026-12-23)
Auditoría frase a frase completa de las secciones 2–10 (solitario excluido). Se escribieron 7 pruebas dedicadas (`cov/a_frases2.js`: preparación 5.x, Rumores, Reabastecimiento soviético 6.1.1, Ginebra 10.0, doble Ginebra en combate, Impacto 8.3, flujo 8.1/8.2) y se etiquetaron aserciones en pruebas existentes (tabla de Impacto, ejemplo 8.2). Resultado: 340 frases normativas, 0 huecos, 312 con ancla propia (antes 247), 28 sólo con pruebas amplias (antes 93; tablas de componentes, cajas de espera, textos de ayuda). Cero fallos del motor. Los 40 restantes quedan listados como límite dentro del oráculo. cov 132/132.
