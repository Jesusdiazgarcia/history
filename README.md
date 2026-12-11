# Crónicas de Obsidiana

Aplicación mobile-first para gestionar personajes y dirigir una campaña de D&D. Puede usarse en modo local o sincronizar una mesa entre teléfonos mediante Supabase.

## Desarrollo local

1. Instala las dependencias con `npm install`.
2. Copia `.env.example` como `.env` y completa `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` desde la configuración de API de tu proyecto Supabase. La clave publicable (o la antigua clave `anon`) puede estar en el cliente; nunca uses `service_role`.
3. En Supabase Auth, activa **Allow anonymous sign-ins**.
4. Ejecuta `supabase_schema.sql` en el SQL Editor de Supabase.
5. Ejecuta `supabase_improvements.sql` después del esquema base para activar copias, actividad e invitaciones renovables.
6. Inicia la aplicación con `npm run dev`.

Si no configuras Supabase, las campañas se guardan solo en ese navegador.

La aplicación se puede instalar desde el navegador compatible y conserva la interfaz sin conexión. Los cambios de campañas remotas se guardan localmente y se vuelven a enviar al recuperar internet. `supabase_improvements.sql` mantiene hasta 168 copias por campaña, como máximo una por hora; el DM puede restaurarlas desde **Historial de campaña**. Los enlaces nuevos vencen en 30 días y pueden renovarse desde el selector de campaña.

## Herramientas para jugadores y DM

- La ficha ofrece un panel de turno rápido, objetivos del personaje y un bloc privado guardado solo en el dispositivo.
- El historial local de tiradas recoge las tiradas de la ficha durante la campaña; no se sincroniza con Supabase.
- Las pantallas de grupo, mesa del jugador y DM explican qué hacer cuando aún no hay personajes, notas, botín o campañas compartidas; los datos remotos muestran un estado de carga mientras llegan.
- Los errores al importar fichas, unirse a una campaña o crearla aparecen junto al flujo correspondiente; el texto ingresado se conserva para corregirlo o reintentar.
- El DM puede previsualizar la mesa pública, revelar pistas privadas una por una y preparar un cierre de sesión con asistencia, diario y botín para revisarlo antes de archivarlo.
- Las plantillas de encuentro reutilizan los enemigos guardados y también recuerdan el entorno elegido.
- Desde el móvil, el DM puede asignar y publicar misiones, compartir tarjetas de PNJ sin revelar sus notas privadas, ofrecer botín, registrar decisiones y publicar consecuencias del mundo.
- En la mesa, cada jugador puede reportar avances de misión e interés por objetos, consultar resúmenes anteriores y confirmar si su ficha está lista o necesita ayuda.
- La ficha incluye un modo de lectura que despeja la vista para consultar la pestaña activa; el turno rápido permite consumir objetos marcados como consumibles y deshacer el último uso.
- Cada campaña puede usar tema Obsidiana, Pergamino o Bosque; el jugador también puede elegir sus habilidades favoritas para el panel de tiradas rápidas. Las preferencias de tema y atajos se guardan en el dispositivo.
- La ficha reúne condiciones, concentración y agotamiento en el panel de turno rápido. Los controles responden al tacto y respetan la preferencia del sistema para reducir movimiento.
- El combate comparte efectos de héroes solo si el DM activa **Compartir efectos de héroes**; nunca publica los efectos de enemigos.
- El modo principiante orienta sobre posibles habilidades según la acción descrita, sin reemplazar el criterio del DM. El control de accesibilidad permite ampliar texto y aumentar el contraste en toda la aplicación.
- Estas funciones se guardan en los campos JSON de campaña ya existentes; no requieren columnas SQL nuevas.
- Las tiradas muestran el dado, el bonificador aplicado y el total; el temporizador del DM admite duraciones predefinidas o personalizadas.
- Las preparaciones de sesión guardan escenas, PNJ, pistas y encuentros con una lista reutilizable; el tablero privado del DM también permite anotar vínculos entre PNJ y facciones.
- El constructor de encuentros estima dificultad con los personajes presentes y guarda el resultado en la biblioteca de combate. La sección de continuidad destaca misiones activas, pistas pendientes y notas sin resolver.
- El DM puede ensayar escenas y encuentros en un espacio temporal aislado: las pistas, turnos y puntos de golpe de prueba se descartan al cerrar y no alteran la campaña.
- La biblioteca del DM incluye cinco campañas originales recomendadas por nivel, con premisa desarrollada, texto de apertura y tres capítulos con decisiones y desenlaces. Al cargarlas, la guía completa queda guardada en las notas privadas junto con sus misiones, PNJ y lugares; no requiere cambios SQL.
- Antes de cargar una campaña, el DM puede revisar las listas y elegir entre añadir sin duplicados o reemplazarlas. Cada capítulo puede completar los campos vacíos de preparación sin tocar notas existentes; **Iniciar sesión** captura asistencia y escena, y enlaza seguimiento, temporizador, iniciativa y cierre.
- **Respaldo Campaña** exporta el estado compartido y privado completo como JSON. Importar un respaldo pide confirmación y reemplaza los datos de la campaña activa; los respaldos anteriores siguen siendo compatibles.
- La búsqueda global se abre desde el botón flotante o con `Ctrl+K`; el contenido privado solo se incorpora a los resultados dentro de la página del DM.
- En las pantallas de jugador, la navegación inferior móvil da acceso a Mesa, Ficha, Grimorio y Combate. El inventario se mantiene compacto y sus controles aparecen al expandir cada objeto.
- Los jugadores pueden activar avisos de turno y vibración opcional; las preferencias se guardan por campaña. Los cambios de voto, avance e interés por botín permiten deshacer durante unos segundos.
- El DM abre el **Centro de mando** en modo simple o avanzado. En avanzado puede ordenar escenas con notas privadas y publicar solo su título y descripción al proyector.
- La vista de proyector muestra únicamente la escena y los datos públicos del tablero; el estado de sincronización y la actividad reciente permiten revisar qué jugador hizo cada cambio.

## Sincronizar una party

- El DM crea una campaña compartida y copia el código de invitación para enviarlo a los jugadores.
- Cada jugador abre la aplicación en su teléfono y elige **Unirse a campaña** para introducir el código.
- La aplicación crea una identidad anónima en cada dispositivo: no pide email ni contraseña.
- Los datos publicados para jugadores se sincronizan en `campaigns`. Las notas, tramas, herramientas y secretos del DM se guardan por separado en `campaign_private_state`, cuya política permite leerlos y modificarlos solo a la identidad propietaria.
- El indicador diferencia guardado local, cambios pendientes, sincronización y errores; al guardar muestra la hora de la última sincronización. Si falla mientras hay conexión, permite reintentar.
- Si no hay conexión, los cambios quedan guardados en el dispositivo y se reintentan al volver internet. Si la campaña también cambió en otro dispositivo, se conserva la versión local, se avisa y se prioriza al sincronizar.

Una identidad anónima vive en el almacenamiento local del navegador. Si se borran sus datos o se cambia de dispositivo, ese dispositivo obtiene otra identidad y debe volver a unirse con la invitación. El DM debe conservar el navegador original y exportar periódicamente un respaldo completo: sin una cuenta recuperable, perder la identidad propietaria también impide volver a abrir sus notas privadas.

El esquema nuevo cierra el acceso público que usaba el sistema anterior. Si ya hay campañas remotas creadas con el esquema antiguo, expórtalas antes de migrar; los registros antiguos sin miembros no se asignan automáticamente a una identidad y quedarán inaccesibles desde la app hasta una recuperación manual.

## Comprobaciones

- `npm run lint`
- `npm test`
- `npm run build`
