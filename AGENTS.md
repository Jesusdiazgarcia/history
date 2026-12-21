# Guía de trabajo para Death & Plays

El objetivo es que un grupo pueda jugar y dirigir una partida sin pelearse con la interfaz. Prioriza que las funciones actuales sean fiables, comprensibles y fáciles de encontrar. Responde en español.

## Antes de editar

- Lee la petición y distingue una consulta, una propuesta visual y una implementación. Respeta el alcance pedido. Si falta un dato que cambiaría la mecánica o pondría en riesgo una partida, acláralo antes de decidir.
- Revisa `git status --short`, `git diff` y `git diff --cached` en los archivos afectados. Conserva el trabajo del usuario y de otros agentes, incluidos los archivos nuevos. Evita reformatear código ajeno al cambio.
- Sigue el flujo desde la pantalla hasta el cálculo y el guardado. Busca primero componentes, funciones y pruebas existentes. Identifica qué debe poder hacer el usuario y qué debe seguir funcionando.
- Para un error, reproduce el caso y anota el resultado esperado. Cuando sea posible, añade una prueba que falle antes del arreglo y pase después.

## Diseño y navegación

- Conserva la identidad de fantasía medieval oscura, los temas y la paleta actual salvo petición expresa. Usa los estilos de `src/index.css` y `tailwind.config.js`.
- Haz evidente la acción principal. Agrupa las opciones secundarias donde ya se buscan. Evita añadir otra pantalla, barra o menú si el flujo existente resuelve la tarea.
- Reutiliza los componentes de `src/components`. Usa `AppSelect` para seleccionar valores, `Icon` para iconos, `ConfirmDialog` para confirmaciones y `BeginnerTip` o `MechanicHelp` para ayuda contextual. Mantén distinguibles selectores, menús de acciones y secciones plegables.
- Escribe mensajes breves en español. Si una acción está bloqueada, explica el motivo y cómo continuar. Acerca la ayuda al control. Evita mostrar identificadores internos o errores técnicos como única explicación.
- Comprueba teclado, foco visible, nombres accesibles, zonas táctiles y contraste. Respeta la preferencia de movimiento reducido. Prueba textos largos y menús abiertos para detectar recortes, solapamientos y desplazamiento horizontal.

## Reglas y datos de partida

- Revisa `src/pages`, `src/components`, `src/utils`, `src/data` y `src/context/GameContext.jsx` según el flujo. Mantén las reglas comprobables fuera de la vista y reutiliza el mismo cálculo para la previsualización y la ejecución.
- Respeta la edición y las reglas de la campaña. Conserva fichas y partidas anteriores al añadir campos. Comprueba la carga de datos antiguos y el ciclo de guardado y restauración cuando corresponda.
- Verifica que cancelar o rechazar una acción no gasta recursos y que aprobarla, reintentarla o reconectar no duplica sus efectos. Incluye oro, experiencia, espacios de conjuro y estadísticas cuando se vean afectados.
- Separa los permisos y la información del DM de los de cada jugador. Comprueba las operaciones compartidas también en la base de datos. Protege los cambios locales ante conflictos y evita sobrescribir silenciosamente la copia remota.
- Usa datos de prueba. Mantén las credenciales fuera del código y de los informes. Distingue los cambios SQL preparados de los aplicados. Respeta el alcance autorizado para publicar o modificar servicios remotos.

## Cómo comprobar el cambio

Selecciona las comprobaciones según el riesgo. Para cambios de código, ejecuta las pruebas específicas y luego `npm test`, `npm run lint` y `npm run build`. Revisa el diff final y ejecuta `git diff --check`. Para documentación basta con verificar el contenido, las rutas y los comandos citados.

| Área afectada | Evidencia esperada |
| --- | --- |
| Interfaz | Abre la pantalla real con `npm run dev`. Completa el flujo en móvil y escritorio, por ejemplo a 390 y 1440 px. Comprueba los anchos intermedios si cambia la distribución. |
| Combate o recursos | Prueba la acción válida, un caso bloqueado y una cancelación. Compara el valor mostrado, el aplicado y el que queda al recargar. |
| Mesa compartida o SQL | Ejecuta `node tools/validate-multiplayer.mjs` con Node 22 o superior. Usa PostgreSQL efímero. Para verificar Realtime, sigue la prueba con perfiles independientes del `README.md` en una campaña de prueba. |
| Importación o respaldo | Importa un ejemplo, guarda, restaura en una copia y compara los datos y adjuntos relevantes. Comprueba también una entrada incompleta. |

Por ejemplo, al cambiar el nivel de un conjuro, verifica que el jugador y el DM ven el mismo coste, que rechazarlo conserva el espacio y que aprobarlo consume una sola vez el espacio elegido, incluso tras reconectar.

## Entrega y relevo

- Resume qué cambió para el usuario, dónde probarlo y qué archivos concentran la modificación.
- Indica qué ejecutaste y el resultado real. Distingue pruebas automáticas, simulaciones y comprobaciones en navegador. Si algo falló o quedó sin comprobar, explica el impacto y cómo verificarlo.
- Explicita decisiones relevantes y pasos pendientes para el siguiente agente. Mantén los fallos visibles. Evita desactivar pruebas, relajar validaciones o atribuir errores a cambios anteriores sin evidencia.
