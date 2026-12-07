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
