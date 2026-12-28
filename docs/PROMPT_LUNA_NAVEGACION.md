# Death & Plays · Plan y prompt de implementación para GPT-6.0 Luna

Actúa como diseñador UX sénior e ingeniero de frontend responsable de Death & Plays. Trabaja directamente en el repositorio. Implementa las fases siguientes en orden, verifica los resultados y entrega los cambios locales con evidencia. Este documento es el encargo completo. No necesitas la conversación anterior.

## Resultado que buscamos

Un jugador con el teléfono en la mano debe poder saber qué ocurre, si le toca responder y qué puede hacer. Un DM en escritorio debe poder preparar una aventura, narrarla, comprobar qué ve el grupo y regresar al mismo punto sin perder el hilo. Conserva la navegación híbrida elegida y todas las funciones existentes. Reduce los destinos ambiguos y las decisiones innecesarias.

La auditoría previa se hizo en Chromium con datos locales. Sus observaciones son casos para reproducir, no métricas de usuarios reales. La guía anterior describe una primera implementación ya existente. Parte del estado actual, verifica qué se resolvió y evita rehacerlo.

## Límites y método

- Lee `AGENTS.md`, `PROJECT_GUIDE.md`, `docs/PLAN_NAVEGACION.md` y `docs/GUIA_DISENO_BOTONES.md`. Revisa `git status --short`, `git diff` y `git diff --cached` antes de editar. Hay trabajo previo que puede estar parcialmente preparado para commit. Preserva el índice, los archivos nuevos y los cambios ajenos. No apliques parches ni ejecutes scripts de reparación encontrados en la raíz por defecto.
- Mantén React, React Router, los estilos de `src/index.css`, la paleta medieval oscura, los temas y el sistema de botones. Reutiliza los componentes del proyecto, incluidos Icon, AppSelect, ConfirmDialog, BeginnerTip y MechanicHelp. No añadas otra barra, panel global, biblioteca visual ni flujo de registro.
- Limita el alcance a interfaz, navegación, accesibilidad, pruebas y documentación. Conserva las reglas, costes, guardado, sincronización, compatibilidad de campañas y permisos. No migres datos para reorganizar una vista. No publiques, hagas commit, push ni cambies servicios remotos.
- Usa datos de prueba. Separa rol visual, permisos efectivos y personaje asignado. Nunca muestres datos privados del DM al jugador ni uses ocultación con CSS como control de acceso. Revisar una ficha, abrir una vista previa o navegar no debe cambiar la participación ni ejecutar acciones de juego.
- En cada fase reproduce el problema, añade una prueba que lo detecte cuando sea viable, implementa el cambio mínimo y repite el recorrido. Corrige regresiones antes de continuar. Si una prueba externa está bloqueada, conserva la evidencia, completa las comprobaciones independientes y declara el límite. Continúa entre fases sin pedir confirmaciones rutinarias.

## Mapa que debe conservarse

| Contexto | 1 | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- |
| Jugador con magia | Inicio | Ficha | Mesa | Grimorio | Más |
| Jugador sin grimorio | Inicio | Ficha | Mesa | Equipo | Más |
| Jugador sin personaje activo | Inicio | Personajes | Mesa | Crear o Aprender según permisos | Más |
| DM | Inicio | Director | Vista de mesa | Combate | Más |

Conserva el dado central en móvil, el panel inferior de Más y la cabecera de escritorio. En teléfono, Vista conserva el icono de ojo y el nombre accesible de vista previa. Respeta los estados Responder, Tu turno y Salvación sin mover la posición central. Conserva la salvación local en ficha y las solicitudes remotas en Mesa según las reglas actuales. La cuarta posición depende del personaje de la mesa aunque se consulte otra ficha.

## Fase 0 · Fijar la referencia y localizar dependencias

1. Arranca la app con `npm run dev`. Prueba un jugador a 390 × 844 y un DM a 1440 × 844. Registra el punto de partida, toques, destino, primer contenido visible y retrocesos. Guarda capturas de referencia con datos ficticios.
2. Reproduce una escena publicada sin objetivo, otra con el mismo texto en objetivo y escena, una solicitud pendiente, un turno y una mesa vacía. Revisa también una campaña nueva y otra con escena en curso.
3. Recorre Inicio, Ficha, Mesa, Crónica, Más, Director, Vista de mesa, Combate, Campañas, Cuenta y los resultados de búsqueda. Inventaría cada acción de Herramientas de partida y Herramientas de mesa con su rol, origen, destino propuesto y operaciones disponibles. Incluye edición, importación, exportación y acciones secundarias cuando existan.
4. Usa como punto de partida `src/App.jsx`, `src/components/AdventureNav.jsx`, `src/utils/adventureRoutes.js`, `src/utils/navigation.js` y `src/context/GameContext.jsx`. Sigue cada ruta hasta la vista y la operación real. Comprueba enlaces antiguos, anclas, historial y restricciones de miembro.

**Salida de la fase** — matriz breve de recorridos actuales y pruebas de regresión. Si un problema ya está resuelto, conserva el comportamiento y añade cobertura donde falte.

## Fase 1 · Dar prioridad a la escena y a la acción del jugador

Trabaja principalmente en `src/pages/TablePage.jsx` y en los utilitarios de estado y presentación de la mesa.

- En exploración muestra juntos el título, el inicio del texto publicado y el objetivo relevante. La auditoría encontró un título a unos 435 px y el relato a unos 1209 px, después de controles secundarios. Evita esa separación. Si la escena es extensa, ofrece lectura completa accesible mediante un control claro y conserva saltos de línea.
- Si hay una solicitud, reacción, salvación o turno prioritario, muestra primero la acción necesaria y su contexto. Reutiliza la prioridad de juego existente. Mantén la escena a mano sin desplazar la acción urgente. Una actualización en vivo no debe robar el foco ni interrumpir una edición.
- Si falta personaje o asignación, explica el paso válido. Si no hay escena, indica qué se espera del DM. No invites a esperar otra escena cuando ya hay una publicada y se puede leer.
- Conserva Partida y Crónica. Lleva ayudas extensas, campamento, avisos y actividad secundaria detrás del contenido prioritario. Respeta el contexto del mapa durante combate. Evita repetir el relato en objetivo, resumen y actividad. Revisa `hasSameSceneText` y asegúrate de no ocultar el único ejemplar.
- Mantén `/mesa#acciones` operativo desde Crónica, desde otra ruta y con la página ya montada. Debe abrir la sección correcta y enfocar el destino visible sin quedar debajo de la cabecera.

**Aceptación** — a 390 × 844 con texto normal y ayuda para principiantes activa, en una escena corta sin urgencias se ve el comienzo del relato sin desplazarse. Con una solicitud pendiente se ve la acción prioritaria. Con texto ampliado todo sigue alcanzable. No hay duplicación ni pérdida del relato al alternar Partida y Crónica.

## Fase 2 · Simplificar el Director y recuperar el contexto

Revisa `src/pages/DmPage.jsx`, `src/pages/TablePage.jsx`, `src/utils/navigation.js`, la barra y los accesos de Inicio.

| Sección | Contenido principal | Contenido secundario |
| --- | --- | --- |
| Preparar | Continuar la aventura o iniciar una si está vacía | PDF, escenas, encuentros, resúmenes y recomendaciones según contexto |
| Narrar | Escena activa, texto de lectura, decisiones, avance y publicación | Notas privadas, ambiente y herramientas situacionales |
| Grupo | Asistencia, personajes y recursos | Descansos, experiencia, tesoro y recompensas |

- En Preparar unifica mensajes de bienvenida, recomendaciones y tarjetas de siguiente paso que compiten. Deja una acción principal adaptada al estado. No ocultes la importación manual ni obligues a importar un PDF para narrar. Conserva borradores y lectores al plegar secciones.
- En Narrar diferencia claramente texto privado y contenido que se comparte. Mantén el control explícito de publicación. Vista de mesa debe reflejar solo lo compartido, sin seleccionar personaje, abrir la proyección ni publicar por entrar.
- Reproduce el fallo de Narrar → Vista de mesa → Director que devuelve a Preparar. Haz que Director, Volver y Atrás recuperen la sección, escena y posición de lectura válidas. Evita bucles entre Director y la vista previa. Comprueba también Grupo y Preparar.
- Reutiliza `useVisitState`, `useReturn` y las preferencias existentes cuando corresponda. Revisa cómo se leen y guardan `last_views`. En el código actual las claves internas de Preparar, Narrar y Grupo son `preparar`, `director` y `mesa`. Conserva compatibilidad con `/dm?area=director`, `/dm?area=mesa` y enlaces con `tool`.
- Un enlace explícito válido gana sobre el último destino de una entrada nueva. Atrás recupera su visita. Un acceso genérico recupera el contexto válido del mismo usuario, rol y campaña. Sin contexto usa Preparar para un DM autorizado o el destino seguro permitido. Revalida al cambiar de cuenta, campaña o permisos. No guardes texto privado ni identificadores sensibles en la URL.

**Aceptación** — el DM puede leer a mitad de una escena larga, consultar la vista pública y regresar por cada uno de los tres caminos. Ninguno pierde el punto de lectura ni altera lo compartido. Las entradas directas siguen llegando a la sección solicitada y no se recupera otra campaña por historial.

## Fase 3 · Dar un destino principal a cada tarea

Revisa `RosterPage.jsx`, `TablePage.jsx`, `DmPage.jsx`, `CombatPage.jsx` y `CampaignsPage.jsx` en `src/pages`. Usa el inventario de la fase 0 antes de quitar accesos.

| Intención | Destino principal |
| --- | --- |
| Consultar relato, pistas, diario y recompensas recibidas | Mesa → Crónica para el jugador |
| Administrar asistencia, descanso, experiencia y reparto | Director → Grupo para el DM |
| Consultar o utilizar recursos permitidos al jugador | Mesa o Ficha según la acción |
| Gestionar iniciativa, turnos, mapa táctico y acciones en vivo | Combate para el DM |
| Crear, consultar, importar o elegir personajes | Personajes |
| Cambiar, crear, unirse o gestionar respaldos de campaña | Campañas |

- El Diario de Campaña de Inicio y el Diario del grupo de Crónica usan `sharedJournal`. Reutiliza la implementación que conserve todas las operaciones autorizadas o extrae un componente común. Mantén separado el diario personal. Respeta filtros, entradas antiguas, exportaciones y borradores. Evita dobles escrituras al montar vistas.
- Mantén accesos contextuales cuando acorten una tarea. Si el DM necesita editar el diario, conserva un acceso de gestión a la misma función sin obligarlo a jugar como personaje. Distingue consultar recompensas de repartirlas. No elimines capacidades locales o compartidas por simplificar etiquetas.
- Haz que Crónica se pueda abrir directamente mediante una ruta o ancla compatible con el enrutador existente. Actualmente la pestaña puede depender del estado de visita. Abre la sección antes de desplazar o enfocar. Actualiza búsqueda, tutoriales, enlaces y botones internos.
- Retira Herramientas de partida de Más solo después de verificar que todas sus acciones tienen destino. Conserva `/#gestion` como entrada compatible con enlaces a destinos válidos por rol cuando el enlace antiguo sea ambiguo. No reintroduzcas un menú genérico permanente. Mantén en combate las herramientas necesarias durante un turno.

**Aceptación** — desde ambos roles se encuentra una pista compartida sin confundirla con una nota privada. Crear y editar una entrada produce un solo cambio. Nada desaparece tras recargar. Cada acción del inventario inicial tiene un recorrido probado para los roles autorizados.

## Fase 4 · Reducir Más y aclarar Inicio

- En móvil con lanzador, toma como objetivo seis accesos visibles en Más contando controles auxiliares. Personajes, Equipo, Campañas, Aprender, Buscar y Cuenta. Con guerrero evita duplicar Equipo. Para DM usa Personajes, Campañas, Aprender, Buscar y Cuenta. Adapta los estados sin personaje, miembro y salvación local, priorizando las excepciones funcionales sobre un límite numérico.
- Integra Crear personaje en Personajes cuando esté permitido. Conserva Crear en la barra si falta un personaje y corresponde. Mantén importación, asignación y acceso a la Mesa durante una salvación local.
- Agrupa Preferencias con Cuenta en móvil. Garantiza que un invitado pueda ajustar contraste y tamaño del texto sin autenticarse. Reutiliza el diálogo existente. Conserva en escritorio los accesos directos útiles de cuenta, búsqueda y accesibilidad evitando duplicarlos dentro de Más. Mantén Ctrl+K y los atajos existentes.
- En Inicio haz que retrato y nombre abran la ficha activa. Muestra una acción independiente y visible de Cambiar personaje cuando haya otra opción elegible. Evita botones anidados y dos llamadas principales equivalentes. Mantén el estado de cuenta o invitado, el nombre de campaña y el siguiente paso claros.
- Abrir una ficha ajena no cambia el héroe elegido para la mesa. El cambio explícito debe actualizar Ficha, Mesa y Equipo o Grimorio de forma coherente. Si se pierde la asignación, informa y ofrece la acción permitida sin elegir otra ficha por descarte.

**Aceptación** — con la barra visible y personaje activo, un toque para Ficha o turno, hasta dos para Personajes o Campañas y hasta tres para abrir Preferencias. Cuenta por separado confirmaciones y acciones de juego. Comprueba cada destino tanto con cuenta como en modo invitado cuando esté disponible.

## Fase 5 · Pulido transversal y accesibilidad

- Usa de forma consistente Personajes para fichas, Grupo para gestión del DM, Mesa para participación, Vista de mesa para previsualización, Crónica para historial y Diario del grupo para notas compartidas. Evita alternar Party y Grupo en etiquetas equivalentes. Actualiza ayudas, estados vacíos, resultados de búsqueda y tutorial inicial sin cambiar claves de datos.
- Mantén una acción principal por contexto, acciones secundarias discretas y acciones destructivas distinguibles. Acompaña estados con texto o iconos comprensibles. Corrige flechas de plegables anidados que parezcan abiertos por el estado del padre. Verifica que el indicador refleje su propia sección.
- Comprueba teclado, foco visible, orden lógico, Escape, retorno del foco al disparador, nombres accesibles, estado activo y anuncios de solicitudes. No dejes controles ocultos en el orden de tabulación. Respeta movimiento reducido, alto contraste, ampliación del texto y áreas seguras del teléfono. Apunta a zonas táctiles de 44 × 44 px.

**Aceptación** — las tareas principales son utilizables sin ratón. El menú abierto, los nombres largos, los controles fijos y el teclado del móvil no tapan acciones ni provocan desplazamiento horizontal.

## Fase 6 · Pruebas, documentación y entrega

1. Amplía pruebas específicas donde corresponda. Ejecuta desde la raíz esta selección inicial y después las comprobaciones generales.

```sh
npm test -- src/utils/adventureRoutes.test.js src/utils/tableSelection.test.js src/utils/tableStatus.test.js src/utils/tablePresentation.test.jsx src/utils/combatNavigation.test.js src/utils/campaignSearch.test.js
npm test
npm run lint
npm run build
git diff --check
git diff --cached --check
```

2. Para mesa compartida ejecuta `node tools/validate-multiplayer.mjs` con Node 22 o superior y PostgreSQL efímero según el repositorio. La validación SQL no demuestra el funcionamiento de Realtime. Comprueba la publicación y recepción con dos perfiles independientes y una campaña de prueba siguiendo el README si hay entorno disponible.
3. En navegador prueba 320, 390, 768, 959, 960 y 1440 px. Prioriza jugador a 390 y DM a 1440. Invierte los roles en esos dos tamaños. Incluye texto ampliado, menús abiertos y nombres largos. Distingue emulación de una prueba física.
4. Verifica acceso directo, recarga, Atrás, Volver, cambio de rol, cambio de campaña, pérdida de permisos y cierre de sesión. Prueba ficha consultada distinta de la activa, personaje sin magia y con magia, sin asignación, combate privado y compartido, espera, reacción y salvación. Ningún recorrido de consulta debe gastar recursos o duplicar operaciones.
5. Compara capturas antes y después de Mesa, Narrar, Preparar, Inicio y Más. Mide los toques desde el mismo estado. Registra lo que se ve sin desplazamiento. Si hay participantes disponibles, pide a un jugador nuevo que encuentre una pista y a un DM que retome una escena sin darles instrucciones de navegación. Distingue sus resultados de los recorridos automatizados.
6. Actualiza `PROJECT_GUIDE.md` y `docs/PLAN_NAVEGACION.md` con el mapa real, excepciones y compatibilidad. Revisa el diff final separando cambios previos y propios. No marques como validado aquello que no hayas probado.

## Formato de respuesta final

Responde en español. Incluye un resumen por rol, una tabla de recorridos con antes, después y evidencia, archivos principales, pruebas ejecutadas con resultados reales, limitaciones y pasos breves para comprobarlo. Indica cualquier decisión relevante tomada sin instrucciones explícitas. Si algo queda pendiente, identifica el caso exacto, el impacto y el siguiente paso. Evita porcentajes de avance sin criterios medidos.
