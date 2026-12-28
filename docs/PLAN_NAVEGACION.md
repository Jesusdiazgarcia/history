# Death & Plays · Fase de diseño de la navegación

**Estado** · Implementación local de las fases 0–6. Las tablas siguientes conservan el diagnóstico y los criterios originales; los cambios actuales y las comprobaciones reales se resumen al final. No representa una prueba con jugadores nuevos ni una sesión remota de dos cuentas.

## Decisión principal

Mantener la barra híbrida de cinco posiciones. El jugador debería poder responder «¿con quién juego y qué me toca hacer?» y el DM «¿dónde dejé la escena y qué está viendo el grupo?» desde la primera pantalla. Para conseguirlo, primero hay que hacer predecible el destino de cada acceso.

| Fricción observada en el código actual | Efecto posible en una partida | Decisión propuesta |
| --- | --- | --- |
| «Gestión», «Gestión de campaña», el selector de campaña y «Campaña» del DM llevan a lugares distintos. | Para cambiar de aventura se puede acabar en el diario o en el director. | El nombre de la campaña abre el selector. «Director» abre la preparación y la narración. «Herramientas de partida» abre las utilidades. |
| El mismo listado se llama «Grupo» o «Personajes». «Grupo» también existe dentro del director. | El usuario tiene que recordar qué significa la palabra en cada vista. | «Personajes» para fichas. «Grupo» para asistencia y recursos del DM. |
| Al visitar una ficha, la aplicación actualiza el identificador usado como referencia en la mesa. La barra también considera la ficha que está abierta. | Consultar a otro personaje puede cambiar a quién se refieren los accesos rápidos. | Separar la ficha consultada del personaje con el que se participa. |
| En móvil, la tarjeta del personaje puede sustituir la acción calculada de Inicio por «Ir a la mesa». En escritorio, un lanzador puede tener su ficha dentro de «Más». | Cambiar de dispositivo altera tanto la recomendación como la ubicación de una tarea básica. | Usar el mismo criterio para elegir la acción en ambos formatos y fijar la posición de Ficha. |
| En una tarjeta sin grimorio, «Equipo» abre la ficha sin indicar la pestaña. El acceso desde «Más» sí incluye `#equipo`. | Dos botones con el mismo nombre pueden terminar en secciones distintas. | Todos los accesos a Equipo llevan al inventario del personaje indicado. |
| «Mesa» del DM abre la ruta de participación. El director ya dispone de una vista previa aparte. | El DM puede llegar a «Jugar como…» cuando solo quiere comprobar lo publicado. | Dar acceso directo a la vista previa y conservar la participación deliberada en modo Jugador. |

## Mapa propuesto

La tabla se lee de izquierda a derecha. En móvil se conserva el dado central y el panel inferior de «Más». En escritorio se conserva la cabecera. Los nombres y el orden se mantienen entre dispositivos.

| Contexto | 1 | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- |
| Jugador con grimorio | Inicio | Ficha | Mesa | Grimorio | Más |
| Jugador sin grimorio | Inicio | Ficha | Mesa | Equipo | Más |
| Jugador sin personaje elegido | Inicio | Personajes | Mesa | Crear¹ | Más |
| DM | Inicio | Director | Vista de mesa² | Combate | Más |

¹ Si la creación no está disponible, mostrar la acción válida para obtener una ficha en la mesa. Si esa acción ya es el destino central, usar «Aprender» en la cuarta posición. Evitar dos botones iguales.

² En móvil, rotular «Vista» con el icono de ojo y el nombre accesible «Vista de mesa para jugadores». En escritorio, usar «Vista de mesa». Validar que el DM entiende que está mirando lo compartido. Si «Vista» resulta ambiguo, probar «Mesa» con el mismo ojo y el aviso visible de vista previa.

**Por qué Equipo ocupa el cuarto lugar.** Es una hipótesis para probar con personajes sin magia. Permite consultar armas y consumibles sin pasar por el listado de fichas. Personajes sigue accesible al tocar el nombre del personaje en Inicio o desde Más. Si las pruebas muestran que cambiar de personaje es más frecuente, conservar Personajes en ese lugar. El cuarto acceso depende del personaje elegido para jugar, nunca de una ficha ajena que se esté leyendo.

### Jugador · prioridad móvil

- **Inicio** muestra campaña, estado de cuenta, personaje elegido y una acción principal. El nombre del personaje permite cambiarlo. El listado completo sigue en `/#personajes`, sin repetir de entrada la tarjeta grande del personaje activo.
- **Ficha** conserva Atributos, Combate, Magia cuando corresponda y Equipo. Tocar el nivel lleva a Progreso mediante `/hoja/:id#progreso`. Magia muestra los recursos de la ficha y ofrece «Preparar conjuros» hacia el Grimorio del mismo personaje.
- **Mesa** mantiene Partida y Crónica. En Partida se priorizan las solicitudes, el turno, el mapa compartido y el grupo. Crónica conserva diario y recompensas. El dado cambia de estado sin moverse ni interrumpir una edición.
- **Grimorio** lleva a `/grimorio/:id`. **Equipo** lleva a `/hoja/:id#equipo`. Al entrar por Equipo, solo ese acceso queda marcado como activo. Volver recupera la pestaña de origen.

### DM · prioridad escritorio

| Espacio | Tarea principal | Destino |
| --- | --- | --- |
| Inicio | Retomar la sesión o preparar la siguiente | `/` |
| Director → Preparar | Importar documentos y organizar la aventura | `/dm` con Preparar activo |
| Director → Narrar | Leer la trama privada, avanzar por escenas y decidir qué publicar | `/dm?area=director`, renombrar la pestaña interna «Director» a «Narrar» |
| Director → Grupo | Consultar asistencia y recursos | `/dm?area=mesa`, conservar el parámetro por compatibilidad |
| Vista de mesa | Comprobar lo publicado y volver a la misma escena | `/mesa?preview=dm` |
| Combate | Dirigir encuentros, iniciativa, mapa táctico, turnos y resolución | `/combate` |

La proyección en otra ventana mediante `/mesa?projector=1` sigue siendo una acción explícita del director. Abrir la vista previa no debe proyectar, compartir el combate, tomar control de una ficha ni cambiar el rol. Para participar de forma deliberada se mantiene el selector Jugador/DM de Inicio cuando corresponda. Los permisos de la campaña siguen prevaleciendo sobre ese selector.

## Qué aparece primero en Inicio

Aplicar la primera fila válida para cada rol. La cabecera y el dado deben coincidir con Inicio cuando señalan una tarea urgente. Mantener visible el aviso de sincronización si hay cambios pendientes.

| Estado | Jugador | DM |
| --- | --- | --- |
| Cargando campaña o permisos | Esperar a conocer la asignación antes de sugerir crear una ficha | Esperar a conocer los permisos antes de ofrecer herramientas privadas |
| Sin campaña disponible | Unirse o elegir una campaña | Crear o elegir una campaña |
| Sin ficha válida para jugar | Solicitar ficha, elegir entre las disponibles o crear si se permite | Puede preparar una aventura sin personajes |
| Solicitud vigente del DM | «Responder» abre la solicitud del personaje en Partida | Si hay combate activo, «Volver al combate» |
| Combate en curso | «Salvación», «Tu turno» o «Seguir combate» según corresponda y solo con información compartida | «Volver al combate» incluso si el encuentro es privado |
| Sesión o escena en curso | «Continuar aventura» abre Partida si hay escena publicada | «Continuar sesión» abre Narrar en la escena actual |
| Sin actividad en curso | «Ver resumen» si corresponde, en otro caso «Abrir ficha» | «Preparar sesión» abre Preparar |

Una solicitud ya respondida, cerrada o caducada deja de tener prioridad. En una salvación contra muerte local, abrir `/hoja/:id#salvacion` y dejar Mesa accesible en Más. En una partida remota, dirigir la respuesta a `/mesa#acciones`. Si falta confirmar «Jugar como…», conservar ese paso antes de actuar. Ningún enlace ejecuta una tirada ni consume recursos.

## Qué hacer con Gestión y Más

Retirar el botón genérico «Gestión» de Inicio después de comprobar que todas sus acciones tienen destino. Reutilizar los controles y diálogos actuales. En móvil, «Más» abre un solo panel con filas agrupadas. En escritorio, mantener búsqueda, apariencia y cuenta directamente en la cabecera.

| Entrada propuesta | Qué reúne y dónde se encuentra |
| --- | --- |
| Campaña activa | El nombre en Inicio y «Más → Campañas» abren el mismo selector para cambiar, crear o unirse. Mantener invitaciones y administración de miembros donde ya se gestionan los permisos. |
| Personajes | `/#personajes` reúne abrir, elegir para jugar, crear en `/forja`, importar fichas por archivo o código y exportarlas. El DM también entra por aquí para consultar fichas. |
| Herramientas de partida | Conservar `/#gestion` para exploración, pasivas, descansos, tiradas, botín, resumen y diario según permisos. Añadir un acceso contextual desde Grupo si evita salir del Director para buscarlo. |
| Respaldo de campaña | Dentro de Campañas, distinguir descargar y restaurar una campaña completa de importar fichas. Mantener comprobaciones de propiedad, advertencias sobre PDF, datos privados y confirmación antes de reemplazar. |
| Aprender | «Cómo empezar», práctica en `/aprender` y acceso a la ayuda. Conservar los signos de interrogación junto a cada mecánica. |
| Preferencias | Apariencia, tamaño de texto, sonido, nivel de guía e instalación cuando esté disponible. En la portada de Inicio, conservar elegir, cambiar, restaurar y repetir el vuelo del dragón. Respetar el alcance de cada preferencia guardada. |
| Mi cuenta | `/cuenta` conserva perfil, acceso, recuperación, cierre de sesión y transferencia de campañas locales. Mantener el estado de sesión a la vista y diferenciarlo de la campaña seleccionada y del rol. |
| Buscar | En móvil desde Más. En escritorio mediante el botón existente o Ctrl+K. Mantener las restricciones de resultados privados del DM. |

Orden sugerido en **Más del jugador** · Personajes, Equipo si no está en la barra, Campañas, Herramientas de partida, Buscar, Aprender, Preferencias y Mi cuenta. En **Más del DM**, empezar por Campañas, Personajes y Herramientas de partida. La ficha, el inventario y el grimorio de una persona concreta se abren desde su tarjeta. Omitir las entradas que ya estén visibles en la barra. Evitar submenús encadenados.

## Recorridos que deciden si funciona

| Situación de prueba | Resultado esperado |
| --- | --- |
| Lyra juega y consulta la ficha de otro personaje. El DM pide una reacción a Lyra. | El aviso identifica a Lyra. Un toque lleva a su solicitud. La ficha consultada conserva su contexto y no cambia la asignación. |
| El jugador está leyendo Crónica y empieza su turno. | Tocar el dado abre Partida y enfoca las acciones, incluso estando ya en `/mesa`. Atrás recupera Crónica y su posición. |
| Un guerrero abre Equipo desde su tarjeta, la barra y la propia ficha. | Los tres recorridos muestran el mismo inventario. Tocar el nivel abre Progreso aunque la ficha ya esté montada. |
| El DM lee una escena privada, publica una pista y consulta Vista de mesa. | Solo aparece el contenido compartido. Volver recupera la escena y la posición de lectura. La proyección sigue cerrada. |
| El DM inicia un combate sin compartirlo y luego lo comparte. | El jugador recibe el estado de turno únicamente después de compartir. El DM conserva el control del combate en ambos casos. |
| Un miembro entra por enlace, cambia de campaña o pierde la asignación de su ficha. | Se vuelven a comprobar campaña, presencia y permisos. No se selecciona otra ficha por descarte ni se recupera una vista privada al volver. |
| Una persona quiere cambiar de campaña, otra quiere recuperar su cuenta y otra importar una ficha. | Cada una encuentra la tarea por su nombre. Cancelar conserva campaña, sesión, fichas y datos anteriores. |

## Orden de implementación recomendado

1. **Corregir destinos y contexto antes de mover botones.** Unificar la elección del personaje para Inicio, barra y Mesa. Distinguir consultar de jugar. Corregir Equipo, Progreso y Acciones al cambiar de sección dentro de la misma página. Si solo hay una ficha válida, evitar un selector redundante sin saltarse la asignación remota. Cerrar con pruebas de selección, cambio de campaña, enlaces y vuelta.
2. **Ajustar la barra y el inicio.** Unificar Ficha entre formatos, probar el cuarto acceso, dar al DM su vista previa y mantener una sola acción principal por estado. Conservar los enlaces antiguos, los atajos de turno y el estado de cuenta visible. Validar en partidas locales y compartidas antes de retirar accesos.
3. **Consolidar los menús.** Reubicar las acciones según la tabla, comprobar que se encuentran y retirar Gestión. Conservar los accesos contextuales que acortan una tarea frecuente. Revisar búsqueda, teclado y retorno al cerrar paneles.

### Criterios de aceptación para cada entrega

- Medir el recorrido actual y el propuesto desde el mismo punto de partida. Con la barra visible, buscar un máximo de un toque para ficha o turno, dos para abrir el selector de campañas o el listado de personajes y tres para llegar a una preferencia. Contar aparte las confirmaciones necesarias para actuar.
- Probar primero a 390 px como jugador y a 1440 px como DM. Repetir con roles invertidos, a 320 px y a ambos lados del cambio de diseño de 959 a 960 px. Comprobar nombres largos, texto ampliado, zonas táctiles, desplazamiento, teclado, foco y cierre de Más con Escape.
- Verificar enlaces directos, recarga y Atrás, incluida la vuelta desde una cuenta o un enlace externo. Si no existe una visita anterior válida en la misma campaña, volver a Inicio. No restablecer otra campaña por historial.
- Probar con dos perfiles independientes y una campaña de prueba. Ninguna consulta de una ficha o vista previa debe modificar participación, gastar acciones o revelar información privada.
- Pedir a un jugador nuevo y a un DM que completen los recorridos sin explicarles dónde pulsar. Anotar el primer destino equivocado, los retrocesos y cualquier tarea abandonada. Si una etiqueta confunde, revisarla antes de añadir otro acceso.

## Referencias para implementar

| Responsabilidad | Archivos actuales |
| --- | --- |
| Rutas, permisos y selección de ficha | [App.jsx](../src/App.jsx), [GameContext.jsx](../src/context/GameContext.jsx) |
| Barra, Más y prioridades | [AdventureNav.jsx](../src/components/AdventureNav.jsx), [adventureRoutes.js](../src/utils/adventureRoutes.js), [pruebas de navegación](../src/utils/adventureRoutes.test.js) |
| Inicio, campaña y cuenta | [RosterPage.jsx](../src/pages/RosterPage.jsx), [AccountPage.jsx](../src/pages/AccountPage.jsx) |
| Destinos internos y regreso | [navigation.js](../src/utils/navigation.js), [SheetPage.jsx](../src/pages/SheetPage.jsx), [InventoryPanel.jsx](../src/components/sheet/InventoryPanel.jsx) |
| Partida, director y combate | [TablePage.jsx](../src/pages/TablePage.jsx), [DmPage.jsx](../src/pages/DmPage.jsx), [CombatPage.jsx](../src/pages/CombatPage.jsx), [pruebas de combate](../src/utils/combatNavigation.test.js) |

## Estado de verificación

Comprobado localmente en Chromium con datos ficticios a 320, 390, 768, 959, 960 y 1440 px. La Mesa mostró el inicio de una escena corta sin desplazarse; no hubo desbordamiento horizontal. También se comprobó selección de ficha, navegación a Crónica, estado correcto cuando existe una escena publicada, menú Más, preferencia de texto al 120 %, Escape y retorno del foco, vista de mesa, continuidad del Director con posición de lectura, y apertura de un destino dentro de dos secciones plegables.

Las pruebas unitarias de navegación y estados afectados pasan. No se verificaron con una cuenta remota independiente la invitación, las asignaciones ni Realtime, y no se hizo una prueba moderada de usabilidad. Esos límites se mantienen explícitos; las observaciones de Chromium son de recorridos simulados con datos de prueba.

Cambios aplicados: se conserva la barra híbrida; Crear deja de repetirse en Más cuando ya está disponible desde Personajes; Preferencias y Buscar quedan en los controles inferiores de Más en móvil y Cuenta permanece visible como estado de sesión en la cabecera. El jugador conserva una entrada directa a Crónica. El DM vuelve a Narrar/Preparar/Grupo según su contexto de campaña y usa una vista pública distinta de la proyección. Los anclajes desde Grupo abren tanto el desplegable destino como sus contenedores. Los nombres visibles del grupo se unificaron en español.
