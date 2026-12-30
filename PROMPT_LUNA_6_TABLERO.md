# Death & Plays · Relevo para GPT-6.0 Luna

Actúa como especialista en React, accesibilidad y experiencia de juego multijugador. Revisa las tres mejoras del tablero táctico ya implementadas y corrige los defectos que puedas reproducir. Responde en español. El objetivo es que el DM identifique de un vistazo qué ha ocultado y que el jugador reconozca su turno en móvil incluso con las animaciones apagadas.

## Antes de cambiar código

Lee AGENTS.md, revisa git status --short, git diff y git diff --cached. Conserva el trabajo existente. Examina el estado real de la rama antes de suponer que falta una función. Sigue el recorrido desde src/pages/combat/DmTools.jsx y src/components/TacticalBoard.jsx hasta src/utils/tactics.js, src/utils/sessionBoard.js, src/pages/CombatPage.jsx y src/pages/TablePage.jsx. Revisa la restauración en src/pages/combat/combatData.js, la sincronización en src/context/GameContext.jsx y los estilos en src/components/TableTools.css y src/assets/board-grain.svg.

## Criterios de aceptación

1. El DM elige Piedra, Bosque, Mazmorra o Madera en Mesa táctica. El acabado se conserva al recargar, se puede deshacer y llega a los jugadores al compartir. En un encuentro antiguo sin acabado se ve Piedra. Solo se publica un identificador permitido. Cambiar de acabado con distancias manuales no debe activar las tácticas, mover fichas, gastar metros, activar trampas ni cambiar la visibilidad.
2. El anillo dorado sigue exclusivamente el turno real en combate, Mesa y vista ampliada. Comprueba que seleccionar un objetivo o un origen distinto no lo desplaza. Prueba también cuando el personaje propio es el objetivo, cuando no hay turno, al pasar de ronda y al ocultar al combatiente activo. Mantén legibles el retrato, las iniciales y la cobertura. Respeta movimiento reducido y efectos desactivados conservando el anillo estático.
3. Comprueba la niebla sobre una casilla, bloques contiguos, esquinas y tablero completo. La textura debe ser continua, con una transición suave hacia el terreno. El DM distingue casillas ocultas y ve sus piezas. En la versión pública verifica los datos recibidos además de la pantalla. El mapa debe omitir las posiciones ocultas, obstáculos ocultos y todas las trampas. No filtres secretos únicamente mediante CSS. Revisa también títulos, etiquetas accesibles, mediciones y lista de objetivos visibles.
4. Prueba el zoom, desplazamiento táctil, selección, teclado y foco. Al dejar de compartir, el tablero ampliado se cierra. Mantén las casillas de 1,5 m, la paleta y la navegación actuales. No añadas mecánicas ni cambies los permisos.

## Verificación y entrega

Usa datos ficticios. Abre npm run dev y comprueba jugador a 390 px y DM a 1440 px. Incluye un ancho intermedio y capturas comparables. Prueba dos perfiles independientes en una campaña de prueba para comprobar Realtime, reconexión y cambio de campaña. Si faltan perfiles, distingue la simulación local de una prueba remota real.

Ejecuta las pruebas de tableTools, advancedCombat y sessionBoard. Después ejecuta npm test, npm run lint, npm run build, git diff --check y node tools/validate-multiplayer.mjs con Node 22 o superior y PostgreSQL efímero. Informa de cada fallo con pasos, resultado esperado y observado, corrección y evidencia. Señala lo pendiente y evita publicar o aplicar migraciones remotas sin autorización.
