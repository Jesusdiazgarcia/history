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
- El DM puede previsualizar la mesa pública, revelar pistas privadas una por una y preparar un cierre de sesión con asistencia, diario y botín para revisarlo antes de archivarlo.
- Las plantillas de encuentro reutilizan los enemigos guardados y también recuerdan el entorno elegido.

## Sincronizar una party

- El DM crea una campaña compartida y copia el código de invitación para enviarlo a los jugadores.
- Cada jugador abre la aplicación en su teléfono y elige **Unirse a campaña** para introducir el código.
- La aplicación crea una identidad anónima en cada dispositivo: no pide email ni contraseña.
- Los datos publicados para jugadores se sincronizan en `campaigns`. Las notas, tramas, herramientas y secretos del DM se guardan por separado en `campaign_private_state`, cuya política permite leerlos y modificarlos solo a la identidad propietaria.

Una identidad anónima vive en el almacenamiento local del navegador. Si se borran sus datos o se cambia de dispositivo, ese dispositivo obtiene otra identidad y debe volver a unirse con la invitación. El DM debe conservar el navegador original y exportar periódicamente un respaldo completo: sin una cuenta recuperable, perder la identidad propietaria también impide volver a abrir sus notas privadas.

El esquema nuevo cierra el acceso público que usaba el sistema anterior. Si ya hay campañas remotas creadas con el esquema antiguo, expórtalas antes de migrar; los registros antiguos sin miembros no se asignan automáticamente a una identidad y quedarán inaccesibles desde la app hasta una recuperación manual.

## Comprobaciones

- `npm run lint`
- `npm test`
- `npm run build`
