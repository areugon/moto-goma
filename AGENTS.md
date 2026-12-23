# Guía para continuar Moto Goma con un asistente

Lee también `LEEME.md`, que explica los archivos, los modos y los controles.

## Qué se quiere
- Un juego de motos al estilo de Elasto Mania y Trials Fusion, con aspecto retro.
- Tres modos: Peques (un botón, no se pierde), fácil (con banderas) y difícil (sin banderas, con acrobacias).
- Los textos del juego y la conversación, en español.

## Reglas
- **No cambies `TUNE` en `physics.js`.** El tacto de la moto está probado y aprobado por el autor. Las ayudas van aparte, como en `KidGame`.
- **Todo se maneja solo con flechas y Espacio**, menús incluidos, para poder jugar con un Makey Makey.
- El modo fácil debe seguir siendo fácil. En Peques, no tocar nada o aporrear el botón también debe llevar a la flor.
- Si cambias la forma de un nivel, cámbiale el `id`: los récords se guardan con él.
- HTML, CSS y JavaScript sin dependencias ni compilación. `index.html` debe funcionar con doble clic.

## Cómo funciona
- La física va a 1000 pasos por segundo, en metros y con el eje Y hacia arriba. No depende del dibujo.
- `Bike` es la moto, `Game` las reglas y `KidGame` el modo Peques. `Terrain` resuelve los choques.
- `LEVELS`, `HARD` y `KIDS` son los niveles de cada modo. `sky` es el hueco por el que se circula; `islands`, los sólidos de dentro.
- `window.DEBUG` permite avanzar el juego desde la consola: `DEBUG.play(0)`, `DEBUG.advance(0.016)`.

## Cómo probar
1. Arranca el servidor: `powershell -ExecutionPolicy Bypass -File tools/servidor.ps1`
2. Abre http://localhost:8123/pruebas.html y espera a «Fin». Tarda unos dos minutos y no debe salir ningún FALLO.
3. Para repetir solo una parte, añade un filtro: `pruebas.html#Peques`, `pruebas.html#Islas`.

## Ideas pendientes
- Elegir los colores de la moto y del casco.
- Estrellas por nivel que desbloqueen adornos.
- Editor de niveles sencillo.
- Fantasma de la mejor carrera.
- Cooperativo: una persona lleva el gas y otra inclina.
- Falta probarlo con una placa Makey Makey real.
