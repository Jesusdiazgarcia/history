# Death & Plays

Aplicación para jugar D&D con el grupo. Sirve para crear héroes, dirigir la campaña y llevar el combate en la mesa. Consulta la [guía funcional del proyecto](PROJECT_GUIDE.md) para el mapa detallado de apartados, capacidades existentes y criterios de trabajo.

Funciona en el teléfono y en la computadora. Puede usarse sola, guardando todo en ese navegador, o compartir una campaña entre varios teléfonos con Supabase.

## Empezar

1. Instala las dependencias con `npm install`.
2. Copia `.env.example` como `.env` y completa `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`. Usa la clave publicable (o la antigua `anon`), nunca la `service_role`.
3. En Supabase Auth, activa **Allow anonymous sign-ins**.
4. Ejecuta `supabase_schema.sql` en el SQL Editor de Supabase.
5. Ejecuta `supabase_improvements.sql` después del esquema base.
6. Ejecuta `supabase_combat.sql` para proteger las operaciones de la mesa compartida.
7. Ejecuta `supabase_accounts.sql` para permitir recuperar la lista de campañas de la cuenta autenticada.
8. Ejecuta `supabase_user_profiles.sql` para crear perfiles visibles y preferencias de continuidad.
9. Ejecuta la versión actual de `supabase_character_assignments.sql` para activar la asignación, la creación segura de fichas y la lectura filtrada del roster en campañas compartidas.
10. Ejecuta `supabase_user_activity.sql` para solicitudes, creación de fichas por jugadores, actividad y continuidad de vista.
11. Ejecuta `supabase_campaign_removal.sql` para que el propietario pueda eliminar su campaña compartida y cada participante pueda salir de las ajenas.
12. En Supabase Auth, habilita el proveedor Email y agrega la URL de tu app y `{URL}/cuenta/recuperar` a **Redirect URLs**. Conserva **Allow anonymous sign-ins** para que siga disponible el modo invitado.
13. Arranca con `npm run dev`.

### Habilitar acceso con Google

El botón aparece al abrir el registro o el inicio de sesión si Supabase confirma que Google está habilitado. Si el proveedor está desactivado o la consulta falla, sigue disponible el correo.

1. En Google Cloud crea un cliente OAuth de tipo **Aplicación web**.
2. En **Orígenes autorizados de JavaScript**, agrega el origen local que muestre Vite y el dominio de producción de Vercel.
3. En **URI de redirección autorizados**, agrega `https://<project-ref>.supabase.co/auth/v1/callback`. Es el callback de Supabase, no el de la app.
4. En Supabase, abre **Authentication → Sign In / Providers → Google**, habilita el proveedor y pega el Client ID y el Client Secret de Google. Las credenciales se guardan ahí, nunca en el código ni en `.env`.
5. En **Authentication → URL Configuration → Redirect URLs**, agrega el callback de la app en local (`http://localhost:<puerto-vite>/cuenta/google`) y en producción (`https://<dominio-vercel>/cuenta/google`). El código usa el origen desde el que se abrió la app.
6. Para el botón de **Crear cuenta y guardar partida**, habilita **Manual Linking** en la configuración de Auth de Supabase. Esta opción permite vincular Google a la identidad invitada actual y conservar el ID de usuario y las campañas.

Al entrar con correo o Google desde una sesión invitada con campañas compartidas, puedes cancelar o elegir **Entrar de todas formas**. Las campañas locales se conservan. Las compartidas siguen asociadas a la identidad invitada y se puede perder su acceso, incluidos los cambios pendientes. Para conservar esa identidad, usa **Crear cuenta** antes de cambiar de sesión.

En **Campañas**, selecciona la partida y revisa su nombre. Puedes descargar un respaldo antes de confirmar la eliminación. Una campaña local se borra de este dispositivo. El propietario de una compartida la elimina para todo el grupo. Un jugador solo puede salir y sus fichas quedan disponibles para el DM. Si era la última campaña, se abre una partida local vacía.

Si ya tienes el esquema y el combate actualizados, ejecuta `supabase_accounts.sql` en el SQL Editor. Esta función solo devuelve las campañas de las que la sesión actual ya es miembro; no incluye estado privado ni datos de invitación.

En los modos Asistida y Automática, pulsa **Jugar como** antes de editar una ficha en combate. El primer jugador que vincule una ficha disponible la controla hasta liberarla o hasta que el DM la libere. El DM conserva los controles de turno, las aprobaciones y la crónica. Las propuestas, respuestas y planes se comparten con el grupo. Las tiradas físicas dependen de la honestidad de los jugadores.

Si no configuras Supabase, la campaña queda guardada solo en ese navegador. Las cuentas son opcionales. Al vincular una sesión invitada se conserva su identificador de Supabase y las membresías existentes. Las campañas locales se transfieren solo cuando se eligen y confirman en **Cuenta y campañas**.

Los PDF importados mantienen sus archivos originales en IndexedDB del navegador. La transferencia de una campaña informa cuáles PDF no cruzarán a otro dispositivo y conserva los originales locales; para sincronizarlos se necesita una configuración de Storage que todavía no forma parte de esta migración.

La pantalla Cuenta permite definir un nombre visible y escoger un emblema, iniciales o la foto de Google para la identidad persistente o la sesión invitada. El perfil no muestra el correo a otros usuarios. Las preferencias guardan la última campaña y personaje; la reanudación se limita a campañas remotas que la cuenta todavía tiene disponibles. El resto del estado de usuario y sus pendientes de implementación está en [docs/USER_SYSTEM_IMPLEMENTATION.md](docs/USER_SYSTEM_IMPLEMENTATION.md).

En **Grupo**, el DM puede desplegar el roster de cuentas de la campaña compartida. Muestra nombre, avatar, rol y estado de conexión cuando Presence lo confirma; permite asignar, reasignar o liberar fichas. Con la versión actual de `supabase_character_assignments.sql` aplicada, el servidor devuelve al jugador solo sus fichas y combina sus cambios sin reemplazar las de otras personas; Roster, Mesa, Combate y la ficha respetan esa asignación. Al aceptar una invitación, un miembro nuevo puede crear una ficha o añadir una copia de una de sus fichas locales. Las campañas existentes requieren que el DM asigne personajes desde Grupo. Sin la migración, el cliente ya no usa la lectura antigua del roster para miembros; pide activar la migración antes de consultar o agregar fichas.

En **Inicio → Invitar jugadores**, comparte el enlace o muestra el QR. El jugador puede entrar como invitado o identificarse primero. Al entrar, elige crear una ficha o copiar una ficha local existente; también puede importar un archivo o código desde Personajes. La copia queda en la campaña y la ficha original no se modifica. En **Campaña → Grupo → Integrantes de la campaña**, el DM resuelve solicitudes y gestiona el acceso. Retirar a un integrante conserva sus fichas y caduca el enlace para todos. Para seguir invitando hay que renovarlo.

**Inicio → Actividad de la campaña** reúne los últimos 50 avisos de la cuenta en esa campaña. Las solicitudes de turno y las reacciones siguen en la mesa. Los PDF originales continúan en el navegador de origen.

## Validar la mesa compartida

Si ya usabas la mesa antes de añadir los susurros, las transferencias de oro y el nivel de ranura, vuelve a aplicar `supabase_combat.sql` en el SQL Editor del proyecto correspondiente. La versión anterior rechaza estas operaciones con `combat_permission_denied`.

Para comprobar las migraciones y las políticas principales en un PostgreSQL temporal con Node 22, ejecuta desde la raíz del proyecto

```sh
npm install --prefix tools --no-save --no-package-lock --ignore-scripts @electric-sql/pglite@0.6.3
node tools/validate-multiplayer.mjs
node tools/validate-user-profiles.mjs
node tools/validate-character-assignments.mjs
```

La prueba utiliza identidades simuladas: un DM, jugadores y usuarios ajenos a la campaña. Ejecuta las políticas y los disparadores de PostgreSQL, prueba escrituras sobre versiones antiguas y combina los cambios con la misma función que usa la app. No lee `.env` ni envía datos a Supabase. Para validar perfil y preferencias de forma aislada, ejecuta además `node tools/validate-user-profiles.mjs`; comprueba RLS, acceso entre compañeros, altas de Auth, avatares predeterminados e idempotencia.

Para comprobar Supabase Realtime en una campaña de prueba, usa perfiles de navegador independientes. Invita a dos jugadores y vincula una ficha distinta en cada perfil. Pide una tirada grupal, comprueba que llegan ambas respuestas sin recargar, prueba una tirada oculta y cierra el encuentro. Verifica que cada ficha recibe su recompensa una sola vez, incluso después de reconectar.

## Qué se puede hacer

### Grupo (pantalla de inicio)

- Crear una ficha nueva desde cero.
- Importar fichas y exportarlas.
- Marcar personajes como favoritos y ordenarlos por clase, nivel o nombre.
- Filtrar la lista y buscar personajes.
- Cambiar la portada de la campaña (solo el DM propietario).
- Crear una campaña, unirse a una con un código y compartir el enlace de invitación.
- Elegir el tema de la campaña: Obsidiana, Pergamino o Bosque.
- Ver el diario de campaña y el historial de versiones guardadas.
- Exportar un respaldo completo de la campaña e importarlo en otro dispositivo.
- Abrir la búsqueda global con `Ctrl+K`.

### Forja (crear personaje)

- Seguir una creación guiada paso por paso: raza, clase, trasfondo, atributos, habilidades y equipo.
- Ver un consejo corto en cada paso.
- Cambiar de paso sin perder lo escrito.
- Escribir una historia opcional en el paso 5, junto al retrato. Se conserva en el borrador.

### Hoja de personaje

- Ver y editar puntos de golpe, clase de armadura, atributos, salvaciones y habilidades.
- Leer, editar o borrar la historia desde **Atributos → Historia del personaje**. Se guarda con la ficha y se incluye al compartirla.
- Administrar ataques, conjuros, inventario y monedas.
- Llevar condiciones, concentración y agotamiento en el panel de turno rápido.
- Anotar objetivos del personaje y un bloc privado que solo queda en el dispositivo.
- Tirar dados desde la ficha y consultar el historial local de tiradas.
- Usar descanso corto y descanso largo.
- Cambiar a modo lectura para despejar la vista.
- Elegir habilidades favoritas para las tiradas rápidas.
- Confirmar si la ficha está lista para la sesión o si necesita ayuda.

### Grimorio

- Consultar conjuros por nivel y por clase.
- Preparar conjuros y gastar ranuras.
- Buscar un conjuro por lo que quieres lograr.

### Combate

Con una imagen en **Fondo y cuadrícula**, el DM puede elegir **Señalar** y tocar una casilla para marcar el destino. Para trazar una ruta, toca el origen y los puntos en orden. Puedes quitar el último punto o borrar la señal. El trazado no mueve fichas, gasta metros ni activa trampas. Para colocar una ficha manualmente usa **Mover → Colocar sin gastar movimiento ni activar trampas**. La señal se ve en Mesa si compartes el combate y el tablero sin niebla. Se limpia al cambiar el turno, editar el mapa o mover una ficha.

**Mesa táctica** se abre desde Combate. El DM puede mover miniaturas con un arrastre o tocar la ficha y su destino. Cada paso, incluidas las diagonales, equivale a 1,5 m. Desde **Terreno y visibilidad** se eligen tableros de 12 × 8 a 40 × 30 casillas, se pintan superficies y elementos decorativos, se calibra un fondo por URL y se editan paredes, puertas, trampas y niebla. Se pueden guardar, exportar e importar diseños JSON. Un diseño guardado puede asociarse a la escena actual del Director. Las superficies pintadas y los objetos decorativos son visuales. El terreno difícil sí aplica su coste de movimiento. La imagen de fondo queda privada mientras la niebla está activa para no revelar zonas ocultas. El alcance y la línea de visión son orientativos. Usa **Área** para seleccionar un círculo o un cuadrado y enviar las fichas a acciones de grupo. Activa **Mostrar al compartir combate** para publicar el tablero en Mesa. Los jugadores pueden medir y consultar áreas sin mover las fichas. **Restablecer mapa** vuelve a las distancias manuales.

**Asistente del DM** muestra las acciones del turno, los efectos a punto de expirar y las salvaciones de concentración pendientes. Para que tire el jugador, solicita una salvación de concentración con la misma CD desde la mesa compartida. Al resolverla se procesa el primer golpe pendiente de esa dificultad.

**Monstruos** aparece al añadir una criatura. El perfil se puede editar para el encuentro y se conserva en las plantillas. Elige el tipo de daño para aplicar defensas. Los ataques múltiples se resuelven uno por uno. El DM decide los efectos narrativos y las salvaciones de guarida.

**Campamento** se abre en Campaña → Mesa o Combate → Descanso y Botín. El DM inicia el descanso y los jugadores confirman en Mesa. El DM también puede marcar a los presentes que jueguen sin teléfono. Gastar un dado de golpe aplica la curación de inmediato, incluso si se cancela el descanso. El resto de la recuperación se aplica al completarlo. Para activar la protección de las confirmaciones compartidas en instalaciones existentes, vuelve a ejecutar `supabase_combat.sql`.

En **Preferencias de apariencia y accesibilidad**, elige Principiante para ver consejos, Intermedio para consultarlos a demanda o Avanzado para ocultar la guía contextual. La preferencia se guarda en el dispositivo.

- Armar un encuentro y tirar iniciativa.
- Llevar el orden de turnos con la tarjeta del turno actual y el carrusel de próximos.
- Anotar acción, acción adicional, movimiento y reacción de cada combatiente.
- Aplicar daño y curación, con crítico, y ver el resultado en el registro.
- Agregar estados y controlar la concentración con su salvación.
- Resolver salvaciones contra muerte cuando un héroe llega a 0 PG.
- Ver la ceremonia del caído: tarjeta apagada, nombre tachado, sello "Cayó" y franja de caídos. Los PNJ caídos salen del orden de turnos.
- Anotar el último golpe de cada héroe: cuánto, quién y en qué ronda.
- Buscar enemigos en el bestiario SRD, agregar PNJ propios y duplicarlos.
- Guardar y reutilizar plantillas de encuentro.
- Pedir una tirada a toda la party.
- Compartir la mesa para que los jugadores vean turno, ronda y efectos de héroes.
- Cambiar a la vista de jugadores.
- Deshacer cambios y reiniciar el encuentro.

### Mesa del DM

- Trabajar en tres áreas: Resumen, Preparar y En mesa.
- Ver alertas de continuidad: misiones activas, pistas pendientes y notas sin resolver.
- Preparar la sesión: escenas, PNJ, pistas y encuentros.
- Cargar campañas de ejemplo ya escritas, por nivel, con capítulos y desenlaces.
- Publicar escenas al grupo y al proyector.
- Anotar vínculos entre PNJ y facciones en un tablero privado.
- Publicar votaciones, asignar misiones y ofrecer botín.
- Registrar decisiones y consecuencias del mundo.
- Ver quién está listo para jugar, quién pidió ayuda y quién falló la preparación.
- Usar un temporizador de turno con duraciones predefinidas o propias.
- Recibir **avisos de la mesa**: un jugador toca "Listo", "Pregunta" o "Ayuda" y aparece aquí con la hora.
- Ensayar escenas y encuentros sin tocar la campaña.
- Cerrar la sesión con asistencia, diario y botín, y archivarla.
- Restaurar copias anteriores desde el historial de campaña.

### Mesa del jugador

- Elegir con qué personaje participas.
- Ver el combate en curso: ronda, turno actual, siguientes turnos y todos los combatientes.
- Marcar a un enemigo como objetivo; el DM ve a quién elegiste.
- Enviar avisos al DM con un toque: **Listo**, **Pregunta** o **Ayuda**. Tocar de nuevo retira el aviso.
- Ver **"Lo que me pasó a mí"**: una fila por héroe con sus PG, sus condiciones, su último golpe y qué le toca hacer, sea o no su turno.
- Activar avisos de turno y vibración.
- Votar en la decisión del grupo.
- Reportar avance de misiones y marcar interés en el botín.
- Leer el diario, las notas compartidas, el botín y las pistas conocidas.
- Abrir el modo proyector, que muestra solo la escena y los datos públicos.

### Aprender

- Practicar las tres tiradas básicas: prueba, ataque y daño. Nada de lo que hagas ahí cambia la campaña.
- Leer nueve minitutoriales cortos sacados de los manuales: turno, acciones, ataques, 0 PG, concentración, descansos, dificultad, presupuesto de encuentro y bloque de estadísticas.

### En toda la app

- Instalar la app en el navegador y usarla sin conexión. Los cambios se guardan y se reenvían al volver internet.
- Aumentar el texto y el contraste desde las opciones de accesibilidad.
- Respetar la preferencia del sistema de reducir movimiento.
- Navegar desde el teléfono con la barra inferior: Mesa, Ficha, Grimorio y Combate.

## Campaña compartida

- El DM crea la campaña y comparte el código de invitación.
- Cada jugador elige **Unirse a campaña** y pega el código. No hace falta email ni contraseña: cada dispositivo crea una identidad anónima.
- Lo público se sincroniza en `campaigns`. Las notas, tramas y secretos del DM se guardan aparte, en `campaign_private_state`.
- El indicador muestra si está guardado, pendiente de envío, sincronizando o con error. Si hay conflicto, se conserva la versión local y se avisa.
- Los enlaces nuevos vencen en 30 días y se pueden renovar desde el selector de campaña.

Una identidad anónima vive en el navegador. Si se borran los datos o se cambia de dispositivo, hay que volver a unirse con la invitación. Exporta un respaldo completo de vez en cuando.

## Comprobaciones

- `npm run lint`
- `npm test`
- `npm run build`

## Otros archivos del proyecto

- `prototype/`: maquetas y capturas, aparte de la app. No se usan en producción.
- Sigue el orden de SQL en **Empezar**. Si ya tienes todas las migraciones hasta `supabase_user_activity.sql`, aplica solo `supabase_campaign_removal.sql`. Evita volver a aplicar el esquema base aisladamente porque puede restaurar funciones o permisos anteriores.
