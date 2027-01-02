# Death & Plays · guía funcional del proyecto

> Documento de orientación para personas y asistentes de IA. Describe el producto y las funciones que ya existen para que el trabajo futuro parta del sistema real y no vuelva a proponerlas como si faltaran.
>
> **Mantener al día:** cuando una función cambie, actualiza la sección correspondiente y, si cambia un flujo importante, añade una nota a «Estado de las capacidades». No copies secretos, `.env`, datos personales ni credenciales en este documento.

## Identidad y propósito

**Nombre del producto:** Death & Plays. Es el nombre del manifiesto PWA y de la marca usada en la interfaz.

**Qué es:** una aplicación web instalable para crear personajes y dirigir/jugar campañas de D&D. Reúne fichas, reglas y dados, dirección narrativa y combate táctico. Se puede usar en un dispositivo en modo local o compartir una campaña mediante Supabase.

**Audiencia:** DM y jugadores. La app debe dejar claro quién controla cada acción, qué información es pública y qué queda en manos del DM.

**Dirección de UX:** fantasía medieval oscura, mesa de rol viva, miniaturas, cartas, mapas y pergaminos. La interfaz tiene que sentirse como un juego sin volverse difícil de leer o manejar. Mantén los temas y colores actuales salvo petición expresa. Prioriza las acciones frecuentes y evita sumar secciones principales cuando un control dentro del flujo existente sirve.

**Reglas:** el producto está orientado a D&D 5e 2024. No asumas que toda regla o dote está automatizada: comprueba los datos, cálculos y pruebas existentes antes de ampliar cobertura o afirmar compatibilidad completa.

**Nombre legado:** «Crónicas de Obsidiana» aparece en archivos históricos de marca. No es el nombre actual de la app ni debe usarse para renombrar la campaña del usuario. El nombre del producto es Death & Plays; cada campaña tiene su propio nombre.

## Mapa de navegación

| Ruta | Apartado | Para qué sirve |
| --- | --- | --- |
| `/` | Inicio | Elegir la vista, cambiar de campaña y continuar la partida según su estado. |
| `/campanas` | Campañas | Cambiar, crear, unirse por código, invitar y gestionar respaldos según permisos. |
| `/#personajes` | Personajes | Elegir con quién jugar, abrir fichas e importar o exportar personajes. |
| `/forja` | Forja | Crear un personaje con un proceso guiado. |
| `/hoja/:id` | Ficha | Consultar y administrar un personaje. |
| `/grimorio/:id` | Grimorio | Consultar y administrar los conjuros de un personaje. |
| `/combate` | Combate | Preparar y resolver encuentros tácticos. |
| `/dm` | Director | Preparar, Narrar y Grupo. Las rutas `?area=director` y `?area=mesa` abren Narrar y Grupo. |
| `/mesa` | Mesa del jugador | Ver el estado compartido y participar en la sesión. |
| `/mesa?area=cronica` | Crónica | Abrir directamente el diario, el botín y el historial compartido. |
| `/mesa?preview=dm` | Vista de mesa | Consultar lo compartido y regresar al punto de partida sin tomar el control de una ficha. |
| `/mesa?projector=1` | Proyector | Mostrar contenido público de la mesa sin navegación de control. |
| `/aprender` | Aprender | Practicar tiradas y consultar minitutoriales sin alterar la campaña. |
| `/cuenta` | Cuenta | Vincular una sesión invitada, iniciar sesión o transferir campañas locales. |
| `/cuenta/recuperar` | Recuperar acceso | Establecer una contraseña nueva desde el enlace de Supabase. |

La barra mantiene cinco posiciones en ambos formatos. Para un jugador con ficha son **Inicio, Ficha, Mesa, Grimorio o Equipo y Más**. El centro también indica una solicitud, el turno o una salvación. Consultar otra ficha conserva la selección de Mesa. Sin personaje elegido, Personajes y Crear/Aprender ocupan los accesos válidos. Para el DM son **Inicio, Director, Vista de mesa, Combate y Más**; el ojo se llama «Vista» en móvil.

**Más → Campañas** abre el selector, unión, invitaciones y respaldos. **Más → Personajes** lleva al listado; al abrirlo también se puede crear una ficha. El enlace antiguo `/#gestion` sigue funcionando, pero las herramientas de partida se encuentran en Inicio y el DM puede llegar a Exploración, Diario o Botín desde **Director → Grupo**. No se duplica un acceso a Crear cuando el jugador ya tiene personaje.

En móvil, el nombre de cuenta y el estado de sesión permanecen visibles en la cabecera; Cuenta, Buscar y Preferencias se abren desde Más. En escritorio, Cuenta, Buscar y Preferencias quedan directamente en la cabecera. Preferencias incluye apariencia, accesibilidad, sonido, guía e instalación cuando esté disponible. **Aprender → Cómo empezar** vuelve a abrir la guía inicial.

El Director recuerda Preparar, Narrar o Grupo por campaña. Un parámetro válido como `?area=director` abre explícitamente Narrar; una pestaña ya abierta conserva su última sección antes de recurrir a la preferencia de cuenta. Vista de mesa vuelve a esa sección y posición. Proyectar mesa permanece como una acción independiente.

## Apartados y funciones

### 1. Inicio y grupo (`/`)

Es la entrada para escoger con qué campaña y rol se va a trabajar. Presenta una acción recomendada para retomar la partida, el grupo de personajes y utilidades de gestión.

- Crear una campaña local/remota, cambiar de campaña, unirse mediante invitación y compartir o renovar la invitación del DM.
- Elegir entre la perspectiva de DM y jugador. En una campaña compartida, la membresía limita el rol; el selector no concede permisos de base de datos.
- Desplegar Personajes para marcar favoritos, elegir con quién jugar y abrir una ficha, su Equipo o su Grimorio. Cada ficha se puede descargar como JSON o compartir mediante código.
- Abrir **Campañas** para cambiar, crear o unirse a una campaña, invitar y gestionar respaldos. Al aceptar una invitación como miembro nuevo, se puede crear un personaje o copiar uno existente de una campaña local; la copia no altera el original.
- Confirmar la eliminación de la campaña activa local o, si eres propietario, eliminar la compartida para todos. Un miembro solo puede salir. Las dos operaciones remotas requieren `supabase_campaign_removal.sql` después de `supabase_user_activity.sql`.
- Consultar diario, botín, recompensas e historial de campaña, además de exportar/restaurar respaldos.
- Al importar una ficha por archivo o código, confirmar la sustitución si ya existe. Se conservan cantidades, sintonización y cargas del equipo.
- Para reanudar un combate, descargar el respaldo desde el dispositivo donde lo dirige el DM. El archivo incluye el encuentro privado local y conserva la escena al restaurar los PDF. Si un respaldo antiguo solo incluye la mesa pública, la aplicación avisa antes de restaurar sin combate activo.
- Abrir búsqueda global con `Ctrl+K`.

### 2. Forja (`/forja`)

En el paso 5 se puede escribir la historia opcional del personaje (`backstory`). Se conserva en el borrador y se edita desde Hoja → Atributos → Historia del personaje. Viaja con la ficha compartida y es independiente del trasfondo de reglas (`background`) y de las notas privadas.

Asistente guiado para crear personaje. Reúne especie/linaje, clase, trasfondo, atributos, habilidades, equipo y opciones iniciales. Conserva lo escrito al moverse entre pasos y muestra ayuda contextual. La Forja prepara una ficha; la administración normal continúa en la Hoja.

### 3. Ficha de personaje (`/hoja/:id`)

Vista principal de un personaje para revisar y modificar su estado.

- Datos, atributos, salvaciones, habilidades, PG, CA, velocidad, iniciativa, sentidos y defensas.
- Combate: ataques, armas, fórmulas, acciones de clase/dote compatibles y tiradas.
- Equipo e inventario: equipar, cantidad, peso, consumibles, cargas, sintonización, rareza y monedas. El inventario aplica operaciones de oro y muestra el saldo/cambio.
- Progresión: experiencia o hitos, subir de nivel, decisiones de clase, dotes, mejoras de característica, subclase y multiclase según las opciones disponibles para esa ficha.
- Grimorio y recursos: espacios, conjuros preparados/conocidos y recursos de clase.
- Estado rápido: condiciones, concentración, agotamiento, descansos, dados de golpe y salvaciones contra muerte.
- Objetivos, notas privadas del personaje, historial local de tiradas, modo lectura y estado de preparación para sesión.

Las fichas y el estado de personaje participan en guardado local y, cuando corresponde, en la sincronización de la campaña.

### 4. Grimorio (`/grimorio/:id`)

Libro de conjuros del personaje. Permite buscar y filtrar conjuros, consultar sus reglas y administrar preparados/conocidos y espacios. El uso desde otros flujos debe consumir el recurso que se muestra y confirmar el mismo coste que finalmente se aplica. El DM puede consultar la biblioteca durante la preparación y el juego.

### 5. Combate (`/combate`)

Mesa para preparar y llevar un encuentro. Guarda el encuentro de cada campaña localmente y sincroniza el estado compartido cuando el DM activa esa función.

- Preparar criaturas desde bestiario SRD, PNJ propios, duplicados y plantillas. Los perfiles pueden ajustarse para el encuentro.
- Tirar iniciativa, ordenar turnos y seguir ronda, turno actual y siguientes.
- Llevar acciones, acción adicional, movimiento, reacción, PG, daño, curación, condiciones, concentración, salvaciones contra muerte, efectos temporales y dados de daño.
- Aplicar opciones avanzadas disponibles para clases, dotes, armas y efectos activos. Las reglas que no estén modeladas siguen necesitando decisión del DM.
- Usar mapa táctico de 12 × 8, 20 × 15, 30 × 20 o 40 × 30 casillas, miniaturas, distancias, medición, áreas y vista compartida. El DM puede pintar terreno, colocar decoración, importar fondos HTTPS calibrables y guardar/importar/exportar diseños JSON por campaña. Los diseños guardados se pueden vincular a la escena activa del Director. El agua y el fuego decorativo tienen efectos opcionales. Materiales pintados y objetos decorativos son visuales. Terreno difícil conserva su coste y el DM conserva la decisión de reglas. Con niebla, las imágenes completas quedan ocultas a jugadores para proteger secretos.
- Consultar asistente del DM, acciones del turno, reacciones, ayudas de combate, dados y registro de actividad.
- En la mesa asistida y automática, el primer ataque gasta la acción. Los ataques restantes se comparten entre la ficha del jugador y la tirada rápida del DM. Una acción ya usada sin contador en una partida antigua permanece gastada.
- Al aprobar el uso de un objeto con cargas se descuenta una carga. Anular la propuesta conserva el objeto y sus cargas. Anular un movimiento no publica el recorrido privado revisado por el DM.
- Deshacer acciones recientes cuando sea posible y reiniciar el encuentro.
- Finalizar mediante una revisión: resultado, participantes, PX/hitos, monedas, botín y nota. Al confirmar, registra el resultado y aplica las recompensas una vez. Hay una ruta separada para repartir PX sin cerrar el encuentro; no dupliques XP al añadir automatizaciones.
- Si se abre desde una escena del Director, recibe la propuesta del encuentro para revisarla antes de añadirla. Al cerrar, devuelve un resultado asociado a esa escena.

### 6. Campaña y herramientas del DM (`/dm`)

La navegación interna tiene tres áreas: **Preparar**, **Director** y **Grupo**.

**Preparar** concentra configuración y materiales: guía de sesión, campaña/aventura, escenas, PDF, personajes no jugadores, lugares, pistas, relaciones, misiones, objetos y encuentros. Puede cargar módulos de ejemplo. El formateador/lector de campaña interpreta material importado para ayudar a organizar capítulos, escenas, fichas y encuentros; la interpretación se revisa porque los PDF varían y pueden perder orden o contexto. Los originales se almacenan en IndexedDB local.

**Director** permite navegar la trama, conservar la posición de lectura, preparar el texto que se comparte, mantener notas privadas, revelar pistas, registrar decisiones y consecuencias y revisar vínculos sugeridos entre escenas, PNJ, objetos, mapas y encuentros. El lector distingue el borrador del DM del texto publicado al grupo. Cada escena narrativa puede marcarse como pendiente, en curso o completada. Los encuentros identificados desde una escena pasan a Combate como propuesta editable; el resultado vuelve a Director y el DM decide si completa la escena.

**Grupo** reúne asistencia, preparación/listo/ayuda, estado de la sesión, temporizadores, recursos, progresión, votaciones, misiones, botín, descansos y seguimiento del grupo. En campañas compartidas, el DM puede desplegar el roster de cuentas con nombre visible, rol y presencia comprobable, y asignar, reasignar o liberar fichas. Mesa y Combate filtran las fichas remotas del jugador según su asignación. También puede ensayar escenas/encuentros y cerrar una sesión con resumen, decisiones, recompensas y archivo.

El DM también puede abrir la vista de jugador para revisar qué información es pública. Notas, tramas y secretos del DM se guardan en el estado privado de campaña; no se deben mover a estado público para resolver un problema de interfaz.

### 7. Mesa del jugador (`/mesa`)

Vista para quien juega, no para administrar las herramientas del DM.

- Elegir personaje de la campaña y vincularlo con la sesión compartida.
- Ver escena, misiones, diario, pistas conocidas, botín disponible, decisiones/votaciones y notas compartidas.
- Ver ronda, turno, orden, personajes, condiciones, PG, objetivo actual y acciones disponibles cuando hay combate compartido.
- Enviar avisos al DM: listo, pregunta o ayuda; indicar interés/participación cuando el flujo lo permita.
- Responder propuestas de acciones, tiradas, descansos o recompensas que requieran la confirmación del jugador.
- Abrir proyector (`?projector=1`) para mostrar escena y datos públicos. No debe mostrar secretos del DM, tiradas ocultas ni controles administrativos.

### 8. Aprender (`/aprender`)

Área segura de práctica para prueba, ataque y daño. Las tiradas usan el sistema de dados pero no alteran fichas, recursos ni campaña. Contiene nueve minitutoriales de turno, acciones, ataques, 0 PG, concentración, descansos, dificultad, presupuesto de encuentro y bloque de estadísticas. Las ayudas contextuales también aparecen junto a mecánicas relevantes.

### 9. Cuenta (`/cuenta`)

La cuenta es opcional; el juego local y las sesiones anónimas siguen siendo válidos.

- Vincular el usuario anónimo de este dispositivo a correo/contraseña para conservar su identidad y membresías.
- Iniciar sesión con una cuenta existente o recuperar contraseña.
- Si la identidad invitada tiene campañas compartidas, confirmar el cambio de cuenta por correo o Google. Cambiar de identidad puede dejar al invitado sin acceso a sus campañas y cambios pendientes. Las campañas locales se conservan.
- Mantener un nombre visible privado de la cuenta y una foto HTTPS de Google cuando esté disponible; también se puede elegir uno de seis emblemas o iniciales. La elección manual se conserva y no se reemplaza por la foto de Google al recargar. El correo no se publica como nombre visible. Los invitados pueden guardar nombre y emblema opcionales.
- Listar campañas asociadas a la identidad y mostrar su rol DM/jugador.
- Guardar como preferencia la última campaña compartida y el último personaje elegido por campaña; al iniciar sesión se retoma solo una campaña disponible para la cuenta.
- Elegir campañas locales para transferirlas a la cuenta. La transferencia crea una campaña remota y conserva la copia local.
- Al cerrar sesión, se protegen campañas remotas y cambios pendientes antes de volver al modo invitado.

Las campañas locales se migran por elección. Los PDF importados no se transfieren: sus archivos originales siguen en el navegador. La lista de campañas necesita `supabase_accounts.sql` aplicado en el proyecto Supabase; perfil y preferencias necesitan además `supabase_user_profiles.sql`; el aislamiento y la asignación de fichas, la creación de personajes por un miembro y la lectura segura después de una invitación requieren la versión actual de `supabase_character_assignments.sql`. Las solicitudes, la vista reciente y los avisos necesitan `supabase_user_activity.sql` después de las asignaciones. Preparar el SQL en el repo no significa que esté aplicado remotamente. Consulta el estado real en `docs/USER_SYSTEM_IMPLEMENTATION.md`.

**Acceso a partidas compartidas.** El propietario dirige y puede previsualizar la vista del jugador. Los miembros usan Mesa. Desde Campaña → Grupo → Integrantes se gestionan asignaciones y solicitudes. Una baja conserva las fichas, retira el control de combate e invalida el enlace. Los diarios de personaje siguen a la ficha. Las notas personales y los borradores de la Forja se separan por identidad para campañas compartidas.

**Actividad.** En Inicio se pueden leer y marcar las novedades de la campaña activa. La base de datos registra cambios confirmados. Los avisos efímeros de combate siguen en la mesa. El QR se genera en el dispositivo. La invitación pendiente se conserva hasta 30 minutos en la pestaña original.

## Funciones transversales y datos

- **Campaña:** unidad que separa personajes, estado público y estado privado del DM. Cambiar campaña no debe mezclar fichas, progreso, encuentros ni registros.
- **Sincronización:** Supabase Realtime/DB para campañas compartidas. Hay guardado local, estado de sincronización, reintento y revisión de conflictos por cambios. No se debe sobrescribir una copia local pendiente sin comparar.
- **Identidad:** se puede jugar anónimamente. Una cuenta permanente permite recuperar membresías en otros dispositivos, pero no convierte automáticamente cada archivo local (por ejemplo, PDF de IndexedDB) en almacenamiento remoto.
- **Permisos:** rol DM/propietario y rol jugador se aplican por campaña. Los secretos y datos privados requieren RLS y almacenamiento privado, no solamente ocultarse en React.
- **PWA/offline:** instalable, adapta móvil/escritorio, conserva cambios locales y reintenta sincronizar al volver la conexión. Accesibilidad incluye tamaño/contraste, foco/teclado y respeto a movimiento reducido.
- **Temas:** Obsidiana, Pergamino y Bosque. Conserva identidad y tokens de `src/index.css` y `tailwind.config.js`.

## Estado de capacidades: ya existe, no duplicar

Antes de proponer o implementar una función, comprueba esta lista y el código actual. Un cambio puede pulir o corregir el flujo existente, pero no debería crear una segunda versión del mismo sistema.

- Fichas, Forja, inventario, rarezas, monedas, Grimorio, descansos, experiencia/hitos y flujo de nivelación.
- Roles DM/jugador, campañas, invitaciones, sesiones anónimas, cuenta opcional, lista de campañas de cuenta y transferencia seleccionada de campañas locales.
- Mesa de combate con iniciativa, turnos, daño/curación, efectos, estado de personajes, dados, mapa táctico, compartir con jugadores, recompensas y cierre confirmado.
- Director de campaña con PDF/formateador, lector, posición narrativa, borradores/publicación, notas privadas, escenas vinculadas a recursos y paso revisable del encuentro a Combate.
- Mesa del jugador con estado de combate/escena, avisos, misiones, votaciones, botín y proyector público.
- Guardado local, sincronización y revisión de conflictos, respaldos con encuentro local del DM, historiales, PWA, accesibilidad, preferencias de guía y práctica/tutoriales.
- Desde el flujo de escena a combate ya se revisa la propuesta, se confirma el cierre y se puede devolver el resultado. No rehagas esa integración para añadir el progreso de escena.

## Límites que una IA debe respetar

1. No presentar una función existente como ausente sin buscar su pantalla, componente, utilidad y pruebas.
2. No cambiar reglas, economía, progresión, permisos, formato de datos ni almacenamiento para resolver un problema visual. Si una decisión cambiaría una partida, aclarar primero.
3. No añadir complejidad de navegación innecesaria. Reutilizar el flujo/pantalla y componentes existentes.
4. No hacer que el parser de PDF avance la historia, otorgue PX, cierre escenas o cargue enemigos sin revisión del DM.
5. No volver a otorgar recompensas al reintentar, reconectar o cerrar un mismo encuentro.
6. Mantener separadas las vistas e información del DM y de jugadores, también en SQL/RLS.
7. Mantener compatibles campañas y fichas existentes; incluir normalización para campos opcionales nuevos.
8. No afirmar que una migración SQL fue aplicada, una prueba pasó, o un flujo visual fue verificado si no hay evidencia.
9. No introducir credenciales ni secretos. Nunca usar una clave Supabase `service_role` en el frontend.
10. Conservar trabajo local previo; revisar `git status`, `git diff` y `git diff --cached` antes de editar.

## Dónde buscar en el código

- Rutas y shell global: `src/App.jsx`, `src/components/AdventureNav.jsx`.
- Estado de partida, campañas, autenticación y sincronización: `src/context/GameContext.jsx`.
- Inicio/personajes: `src/pages/RosterPage.jsx`; creación: `src/pages/BuilderPage.jsx`; ficha: `src/pages/SheetPage.jsx`; Grimorio: `src/pages/GrimorioPage.jsx`.
- Combate: `src/pages/CombatPage.jsx`, `src/pages/combat/`, `src/components/SceneEncounter.jsx`, `src/components/EncounterBalance.jsx`.
- Dirección y campaña: `src/pages/DmPage.jsx`, `src/pages/TablePage.jsx`, `src/components/CampaignReader.jsx`, `src/components/ScenePaths.jsx`, `src/components/CampaignPdfPanel.jsx`.
- Reglas y cálculos: `src/utils/`, datos: `src/data/`. Reutiliza funciones de reglas y recompensas en vez de calcular distinto en cada vista.
- Cuentas: `src/pages/AccountPage.jsx`, `src/pages/DmPage.jsx`, `src/pages/TablePage.jsx`, `src/pages/CombatPage.jsx`, `src/context/GameContext.jsx`, `src/utils/userProfile.js`, `supabase_accounts.sql`, `supabase_user_profiles.sql`, `supabase_character_assignments.sql`, `supabase_user_activity.sql` y `src/components/CampaignAccess.jsx`.
- Mapa rápido para instalación y comprobaciones: `README.md`. Guía de identidad gráfica: `brand/death-and-plays/README.md`.

## Comprobaciones de entrega

Elige las pruebas según el cambio y comunica resultados reales. Para una interfaz, revisar el flujo en móvil y escritorio si hay navegador disponible; si no, indicar el límite. Para progresión/recompensas, probar caso válido, cancelación y reintento sin doble aplicación. Para la mesa remota, revisar perfiles independientes/RLS y distinguir prueba local de cambio remoto.

Comandos base del repo: `npm run lint`, `npm test` y `npm run build`. La validación de Supabase usa `node tools/validate-multiplayer.mjs` con Node 22 y PostgreSQL efímero. No afirmar que prueba Realtime si solo valida SQL.
