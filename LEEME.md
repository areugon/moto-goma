# Moto Goma

Juego de motos 2D con física de muelles. No necesita instalar nada: abre `index.html` en el navegador.

Para seguir desarrollándolo con un asistente, empieza por `AGENTS.md`.

- `physics.js`: la moto, el terreno y las reglas. El bloque `TUNE` del principio reúne todos los ajustes de tacto.
- `levels.js`: los niveles, definidos con listas de puntos.
- `draw.js`: gráficos y texturas, generados por código.
- `game.js`: controles, sonido, menús y récords.
- `pruebas.html` y `pruebas-piloto.js`: un piloto experto comprueba que cada nivel se puede superar y uno torpe mide lo difícil que es. Ábrelo desde el servidor local tras cambiar la física o un nivel.
- `tools/servidor.ps1`: servidor local opcional en http://localhost:8123.

## Modo difícil

Se activa en el menú. Tiene seis niveles propios (`HARD` en `levels.js`), no hay banderas y puntúa mortales y caballitos. La física es la misma en todos los modos.

## Modo Peques

Para quien aún no coordina gas e inclinación. La moto va sola, se endereza y nunca pierde (`KidGame` en `physics.js`, niveles en `KIDS`). Cualquier flecha, Space o un toque en la pantalla salta; otra pulsación en el aire hace una pirueta. Para pausar: Space cuatro segundos, Esc o el botón Pausa.

## Makey Makey

Bastan las cuatro flechas, Space y Earth; no hay que reprogramar la placa.

- Arriba: gas. Abajo: freno. Izquierda y derecha: inclinarse.
- Space: dar la vuelta, o reintentar tras una caída. Mantenido un segundo: pausa.
- En los menús, las flechas eligen y Space acepta.
