# Death & Plays · Sistema de usuarios

## 1. Resumen ejecutivo

Las migraciones se probaron con PostgreSQL efímero. El responsable del proyecto indicó que ejecutó las migraciones en Supabase. Queda por verificar el resultado remoto y el despliegue de Vercel. La siguiente validación requiere un proyecto de prueba con Auth y Realtime, un DM y dos jugadores en perfiles de navegador independientes.

## 2. Seguimiento de las ocho fases

| Fase | Estado | Resultado y comprobación pendiente |
| --- | --- | --- |
| 1. Perfil e identidad | Implementado, pendiente de validación externa | Nombre, iniciales, emblemas y foto de proveedor. Validar vinculación de invitado y accesos reales con correo y Google. |
| 2. Inicio y continuidad | Implementado, pendiente de validación externa | Campaña, personaje y área reciente por cuenta. Verificar cambio de dispositivo y retirada de acceso durante una sesión. |
| 3. Roles por campaña | Implementado, pendiente de validación externa | Propietario como DM y miembros en Mesa. Verificar cambio de campaña con roles diferentes y presencia entre dispositivos. |
| 4. Personajes | Implementado, pendiente de validación externa | Asignación, solicitud, aprobación, liberación, transferencia y creación segura por miembro. Tras una invitación se puede crear ficha o copiar una ficha local. Verificar la actualización en vivo con dos jugadores. |
| 5. Invitaciones | Implementado, pendiente de validación externa | QR, enlace, vista previa y continuidad de 30 minutos. Al unirse, el participante puede escoger ficha. La confirmación de correo en otra pestaña requiere conservar la identidad invitada y el mismo perfil de navegador. |
| 6. Participantes | Implementado, pendiente de validación externa | Presencia por identidad, preparación, fichas, solicitudes y retirada con confirmación. Comprobar el flujo remoto completo. |
| 7. Guardado | Parcialmente implementado | Control de versión y copias pendientes por identidad. Se preservan copias antiguas sin titular y ediciones retiradas. Falta un flujo guiado para recuperar esas copias sin entregarlas a otra persona. |
| 8. Actividad | Implementado, pendiente de validación externa | Eventos privados en servidor y panel contextual. Verificar recepción y lecturas sincronizadas entre dispositivos. |

## 3. Experiencia de uso

Se mantienen Inicio, Cuenta, Mesa y Campaña. Se reutilizan la sesión de Supabase, el almacenamiento local, la navegación, la resolución de conflictos, los controles de ayuda y confirmación y las reglas de progreso. El modo local no necesita una cuenta. Una campaña local solo se transfiere por elección. Los PDF originales siguen en IndexedDB en el navegador de origen.

## 4. Jugadores

En Cuenta, cada persona elige nombre, emblema, iniciales o foto de Google disponible. Una sesión invitada puede personalizarse. El correo queda en la cuenta propia. En Inicio, la situación del combate y las solicitudes pendientes tienen prioridad sobre la última vista. Si no hay ficha asignada, Mesa ofrece los personajes libres por nombre y clase y permite pedir uno o crear uno en la Forja. La selección se recuerda para cuentas permanentes.

La actividad se despliega en Inicio. Muestra hasta 50 avisos recientes de la campaña activa, con enlaces a Mesa, resumen o ficha. Los puntos de experiencia usan el cálculo existente para indicar si ya se puede subir de nivel. Se marca un aviso al abrirlo o todos mediante un botón. Las reacciones continúan en combate. Las misiones y resultados se anuncian como novedades de grupo, sin mostrar recompensas individuales de otra ficha.

## 5. Dungeon Master

En Campaña → Grupo → Integrantes de la campaña aparecen participantes, conexión, fichas, clase y preparación. El DM resuelve solicitudes, asigna, reasigna o libera. Para retirar a alguien usa Gestionar acceso. La confirmación explica que se conserva la ficha y caduca la invitación general. Renueva el enlace antes de invitar de nuevo. El propietario no puede retirarse por esta vía. Una desconexión no libera la ficha. La presencia cuenta identidades únicas y puede indicar estado desconocido.

## 6. Base de datos

- Supabase Auth mantiene la identidad, también anónima. `user_profiles` se inicializa mediante trigger y se completa con datos del proveedor sin reemplazar elecciones personales. `user_preferences` conserva campaña, personajes y áreas.
- `campaign_members` define el rol por campaña. `campaign_character_assignments` relaciona campaña y ficha JSONB con un solo integrante. Las fichas anteriores quedan sin asignar hasta que el DM las distribuya. El control temporal de combate sigue separado.
- `character_requests` permite solicitudes simultáneas. Aprobar una bajo bloqueo de campaña cierra las demás. `create_my_character` añade y vincula una ficha nueva en una misma transacción.
- `user_activity` registra cambios de asignación, resoluciones, aumentos de experiencia e inventario concedidos por el DM, resúmenes, misiones y resultados. Se comparan valores previos y nuevos dentro de la transacción. Reenviar una versión antigua falla y guardar un estado idéntico no emite otra recompensa.

## 7. Permisos y conservación de datos

RLS y las funciones de PostgreSQL limitan acceso por identidad y membresía. El cliente lee el contenido mediante `get_campaign_snapshot`. Cada jugador recibe únicamente sus fichas y diarios, además del estado común. Las notas del DM siguen en `campaign_private_state`. El descanso usa `get_campaign_camp`. Las rutas de dirección redirigen a miembros a Mesa. La vista de jugador del propietario no cambia sus permisos. La foto de proveedor se carga mediante HTTPS. No hay subida de imágenes ni dependencia de Storage.

`sync_campaign_snapshot` comprueba la versión y combina el subconjunto autorizado. Los controles de combate siguen validando la identidad de Auth dentro de funciones con privilegios elevados. Realtime invalida la copia local y se vuelve a consultar el servidor. Al recuperar foco también se actualiza. En una pestaña visible se comprueba la versión cada 45 segundos para detectar bajas que RLS ya no comunica.

Las notas personales y borradores nuevos de campañas remotas se separan por cuenta. El diario narrativo y los recursos pertenecen al personaje. Los cambios pendientes anteriores sin titular no se suben automáticamente. Ante pérdida de asignación se conserva la edición anterior en almacenamiento local bajo el prefijo `dd5e-recovery-` antes de filtrar fichas y diarios. No borrar datos del navegador mientras haya copias pendientes. En un equipo compartido, usar perfiles de navegador independientes. El almacenamiento local no es una bóveda cifrada.

## 8. Errores corregidos

Se corrigieron la referencia a una versión de guardado inexistente, la importación de datos visuales que impedía arrancar el validador Node, la omisión de validaciones de combate desde un RPC, el acceso directo al JSONB de fichas y diarios, las solicitudes concurrentes, la persistencia de control tras una transferencia, el conteo duplicado de pestañas y la selección de campañas revocadas. Se protegió la Forja frente a dobles envíos y la importación de grupos se reservó al DM.

## 9. Comprobaciones automatizadas

- `npm test` pasó 1.112 pruebas en 84 archivos. Incluye caducidad de invitaciones y filtrado de ediciones y bases de comparación sin mutar la copia original.
- `npm run lint`, `npm run build` y `git diff --check` pasaron. Vite advierte de paquetes grandes de dados y simulación. Git avisa de cambios de final de línea en Windows.
- Con Node 22 y PGlite, `node tools/validate-user-profiles.mjs` y `node tools/validate-character-assignments.mjs` pasaron. `node tools/validate-multiplayer.mjs` pasó 32 escenarios. Los 25 originales ejercitan el esquema anterior, incluido el combate de once rondas. Los siete añadidos cargan además las migraciones de usuarios. Cubren permisos, solicitudes, actividad, reintentos, diarios, transferencia en combate y retirada de acceso.

## 10. Navegador

Se abrió la aplicación con Vite. Se revisaron Cuenta, Mesa y Director a 390 y 1440 px y el diálogo de entrada a 390, 768 y 1440 px. Sin desbordamiento horizontal en esas comprobaciones. Se verificaron el foco inicial, un código inválido y la cancelación con Escape que retira la invitación de la URL. No se probó un escaneo de cámara ni los paneles con participantes reales.

## 11. Límites pendientes

La invitación se guarda en `sessionStorage` con caducidad y sin una URL de redirección. Para confirmar correo en otra pestaña se guarda una copia temporal en `localStorage` vinculada al UUID del invitado. Se comprueba su vigencia al recuperarla. En otro dispositivo hay que reabrir el enlace. Las fichas individuales se exportan como JSON o se comparten con un código completo; al usar una ficha local en una campaña compartida se crea una copia con identificador nuevo. Sin la función protegida de asignación, el cliente no carga el roster de un miembro y pide actualizar `supabase_character_assignments.sql`. No se comprobó OAuth real, la entrega de correo, la vinculación de una cuenta invitada real, la recuperación entre dispositivos ni Realtime con varios perfiles. La simulación de PostgreSQL no sustituye esas verificaciones. Validar las copias antiguas con su titular antes de cualquier restauración.

## 12. Activación en Supabase

1. Hacer copia de seguridad del proyecto y de las partidas. Esperar a que todos terminen de sincronizar y cerrar las pestañas antiguas. Probar primero en un proyecto separado.
2. En instalaciones nuevas ejecutar en SQL Editor, por orden, `supabase_schema.sql`, `supabase_improvements.sql`, `supabase_combat.sql`, `supabase_accounts.sql`, `supabase_user_profiles.sql`, `supabase_character_assignments.sql`, `supabase_user_activity.sql` y `supabase_campaign_removal.sql`. En instalaciones que ya tienen los cuatro primeros aplicados, volver a ejecutar la versión actual de `supabase_combat.sql` y después los cuatro últimos. Si ya se aplicó todo hasta actividad, solo falta la última migración. No ejecutar el esquema base aisladamente después, pues restaura permisos y funciones anteriores.
3. Confirmar que Auth conserva invitado, correo y Google según README. Comprobar la publicación Realtime de campañas, estado privado, asignaciones, solicitudes y actividad. Verificar que una cuenta de jugador no puede leer directamente las columnas de fichas o estado.
4. Coordinar la actualización del cliente. Las pestañas antiguas que leen las columnas completas perderán acceso al activar asignaciones. Si falla una migración, interrumpir la publicación, revisar el error y restaurar la copia en el entorno de prueba. No conceder lectura general para resolver errores.

## 13. Vercel

Usar un despliegue de prueba conectado al proyecto de prueba, con las URL de retorno de Auth permitidas. No se añaden variables de entorno ni claves privadas. Mantener `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`. Instalar con el lockfile y compilar con `npm run build`. Validar rutas, invitación y acceso antes de coordinar producción.

## 14. Archivos para continuar

- Identidad y sincronización en `src/context/GameContext.jsx`, `src/utils/userProfile.js`, `src/utils/inviteLinks.js` y `src/App.jsx`.
- Interfaz en `src/pages/{AccountPage,RosterPage,TablePage,DmPage,CombatPage,SheetPage,BuilderPage}.jsx`, `src/components/{CampaignAccess,CampaignInviteDialog,CampaignInviteShareButton,Camp,Icon}.jsx`. El QR se genera localmente con `qrcode.react`.
- Reglas de dotes separadas en `src/data/feats.js` y reutilizadas en `dndData.js` y `featRules.js` para que Node no cargue retratos.
- SQL y pruebas indicados arriba. Ver también README y PROJECT_GUIDE.

## 15. Prueba final con dos jugadores

1. DM desde escritorio y dos perfiles independientes en móvil. Cambiar nombre y avatar. Vincular una sesión invitada y comprobar que mantiene su campaña.
2. Compartir QR y enlace. Probar invitado, correo y Google, cancelar, recargar, renovar e intentar el enlace caducado. Repetir la entrada de un miembro y comprobar que sigue habiendo una sola membresía.
3. Solicitar la misma ficha en ambos perfiles. Aprobar una y revisar el resultado en ambas cuentas. Crear otra en la Forja, recargar y confirmar que nunca se ven diarios ni fichas ajenas.
4. Abrir dos pestañas del mismo jugador. Comprobar presencia, iniciar combate, reclamar, transferir control y rechazar una acción. Verificar que la cuenta anterior pierde acceso y que los recursos se conservan.
5. Conceder experiencia y equipo, publicar un resumen y una misión, reconectar y marcar actividad como leída en otro dispositivo. Comprobar versiones, avisos y recursos sin duplicados.
6. Editar sin conexión, modificar el mismo campo desde el DM y reconectar. Revisar la comparación antes de resolver. Retirar a un miembro, comprobar que conserva la ficha el DM y que el enlace antiguo no permite regresar.
