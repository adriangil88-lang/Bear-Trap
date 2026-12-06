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

## Límites (honestos)
- Los oráculos verifican reglas de nivel de partida (control, marcadores, Ginebra, victoria, conservación, legalidad). La mecánica fina de combate
  (impactos, casualidades, retiradas) sigue verificándose con las pruebas por frase, no con un oráculo independiente de combate completo.
- Un oráculo escrito por la misma persona que el motor puede compartir malentendidos: por eso se contrastó cada discrepancia con el texto del reglamento.
- No hay erratas/FAQ de la editorial que contrastar (no existe FAQ); el Playbook se usó para los escenarios.
