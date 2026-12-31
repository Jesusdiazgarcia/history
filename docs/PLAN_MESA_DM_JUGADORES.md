# Death & Plays · Plan de mejora de la partida compartida

**Estado** · Implementación local en curso sobre `main`. Los cambios de esta entrega cubren relojes compartidos, recorrido de jugador en tableros tácticos y configuración de monstruos por instancia, además del campo opcional de sexo. La conexión real entre perfiles Supabase queda pendiente.

### Avance de esta entrega

| Área | Resultado local |
| --- | --- |
| 2B · Relojes | El reloj del turno se publica con el tablero; el reloj de escena puede avisar al grupo. Ambos se cuentan desde una hora de vencimiento, muestran una alerta descartable y no cambian el turno. Los avisos con la aplicación cerrada quedan fuera. |
| 3B · Movimiento | El jugador puede señalar una casilla desde móvil, previsualizar coste y saldo, y enviar una propuesta. El DM vuelve a calcular el trayecto y al aprobar mueve la ficha y descuenta la distancia. La trampa se resuelve únicamente después de la aprobación. |
| 4A · Datos de monstruo | La instancia admite características, competencias, salvaciones, sentido y velocidad. Las pruebas registran el d20 y el total. Las ventajas situacionales se marcan explícitamente y se anulan ante desventaja. |
| 4B · Ataques | La criatura conserva su ataque antiguo, permite editarlo y añadir, duplicar o retirar ataques. Cambiar de arma mantiene el contador de golpes. Se valida la fórmula antes de tirar. |
| 4C · Habilidades | Se pueden guardar varios rasgos pasivos, acciones y reacciones. Los usos y recargas quedan asociados a cada criatura; el DM ejecuta o anota sus efectos. |
| 5 · Identidad | El sexo es opcional, editable en la ficha y acepta un valor personalizado. Las fichas antiguas se leen sin dato. |

**Verificación realizada** · El movimiento recorrió A1 → D1 (4,5 m), presentó la propuesta al DM y al aprobar terminó en D1 con 4,5 m restantes. El navegador local se comprobó a 390 px. Lint y compilación pasaron; el build conserva el aviso de chunks mayores de 500 kB. La suite requiere otra pasada después de los primeros fallos corregidos. Realtime con dos cuentas no se comprobó.

### Primera entrega local

| Área | Resultado comprobado | Pendiente |
| --- | --- | --- |
| 0 y 1A | Ficha → Atacar en Mesa conserva la segunda arma. Con d20 de 12 y d8 de 5 se aplican 8 de daño. La tirada rápida del DM pasa de dejar libre la acción a gastarla, incluso al fallar, en el turno compartido asistido o automático. | Repetir en Realtime con DM y dos cuentas asignadas. Revisar ataques adicionales por clase y todos los efectos de turno antes de dar por cerrada la equivalencia entre vías. |
| 1A · Defensas y crítico | Envenenador daba 3 en lugar de 6 contra resistencia al veneno. La propuesta ahora usa las dotes del atacante. Contra parálisis se conserva el 5 del d8 y el DM tira solo el d8 extra. Con 4 adicional y +3, el ogro pasa de 17 a 5. | Comprobar decisiones simultáneas de dos dispositivos del DM. |
| 1B | Último ataque visible y detalle privado en **Registro del encuentro → Ataques y dados**. Restauración de 86 entradas en prueba automática. La simulación de publicación interrumpida recuperó un resultado sin repetir el daño. Deshacer restaura vida y acción, retira la entrada privada y marca la propuesta compartida como deshecha. | Verificar corte real de red y conflictos. La recuperación probada usa el mismo controlador, su reserva y el comprobante local. No cubre pérdida del almacenamiento ni cambio de dispositivo. |
| 2A | Control individual en cada tarjeta. Dañar 12 y curar 7 pasó de 17 a 5 y luego a 12. Rechazar una propuesta dejó 17 PG y la acción disponible. | Comprobar las variantes de grupo y PG temporales en partida. |

**Evidencia** · Simulación en Chromium a 390, 768 y 1440 px, con datos ficticios y red externa bloqueada. Se alternaron vistas en un mismo perfil local. Pasaron 44 pruebas específicas, 1174 de la suite completa, lint, compilación, comprobación del diff y 35 validaciones multijugador en PostgreSQL efímero con Node 22. No se aplicaron migraciones remotas.

**Siguiente entrega** · 2B, aviso de los temporizadores, y terminar 3A. El acceso desde Ficha y la respuesta del ataque en el turno ya están disponibles. Movimiento por destino, bestiario avanzado y sexo del personaje siguen pendientes.

**Objetivo de la primera partida de prueba** · Una jugadora ataca desde el móvil. El DM sabe qué ocurrió, cuánto daño se aplicó y qué queda por resolver aunque no haya visto la animación. Recargar o reconectar deja a ambos en el mismo turno y con el mismo resultado.

## Orden de trabajo

| Entrega | Qué se podrá hacer al terminar | Depende de | Riesgo |
| --- | --- | --- | --- |
| 0 · Reproducción | Distinguir un fallo de cálculo de uno de acceso, registro o sincronización | Datos ficticios y perfiles de prueba | Alto |
| 1A · Ataque | Resolver un ataque de principio a fin desde Ficha o Mesa | 0 | Alto |
| 1B · Registro y recuperación | Consultar los dados, reintentar y deshacer sin duplicar efectos | 1A | Alto |
| 2A · PG exactos | Dañar o curar a una criatura desde su tarjeta | 1A y 1B | Medio |
| 2B · Relojes | Avisar al grupo al agotarse el tiempo | 0 y comprobación de permisos | Medio |
| 3A · Turno móvil | Encontrar el ataque, elegir objetivo y ver recursos restantes | 1A y 1B | Medio |
| 3B · Movimiento | Proponer un destino y resolver el recorrido sobre el tablero | 3A y validación multijugador | Alto |
| 4A–4C · Monstruos | Configurar una criatura y usar sus ataques, rasgos y pruebas | 1A y 1B | Medio |
| 5 · Identidad | Indicar o editar el sexo del personaje | Independiente | Bajo |

**Primer corte para jugar** · Entregar 0, 1A, 1B, 2A, 2B y el acceso directo de 3A. Probar una ronda con el DM antes de incorporar movimiento automático. Si la verificación remota se bloquea, avanzar con las pruebas locales, el perfil del monstruo o la fase 5. Dejar la parte remota marcada como pendiente.

**Límites** · Mantener la navegación híbrida, los modos de combate, las reglas de campaña y los permisos existentes. Evitar nuevas pantallas, otro historial en el menú o una reescritura general del combate. Las plantillas reutilizables son una ampliación posterior. No hacen falta para resolver los nueve comentarios.

## Qué debería ocurrir durante una ronda

En el teléfono, Lara ve **Tu turno · 9 m disponibles · Acción disponible**. Toca **Mover**, señala una casilla y comprueba **4,5 m de recorrido · Quedan 4,5 m**. Al resolverse el movimiento, elige **Atacar**, toca al ogro y selecciona su espada. También puede atacar antes de moverse.

En modo asistido, el DM ve la propuesta junto al combate. Puede revisar los dados sin depender de una animación. Al aprobarla, ambos ven **Lara → Ogro · Espada · Impacto · 8 de daño**. El DM puede desplegar los dados y el cambio de PG. La jugadora conserva el movimiento restante y decide cuándo terminar. Si vence el temporizador, el grupo recibe un aviso y el turno sigue abierto.

## Diagnóstico de los nueve comentarios

| Lo que se percibió | Qué hay hoy en el código | Qué conviene hacer |
| --- | --- | --- |
| El reloj termina en silencio para el grupo | Hay dos relojes locales, uno de escena y otro de turno. Ambos avisan al DM. | Compartir el vencimiento de cada reloj y avisar en el dispositivo del jugador. |
| El monstruo siempre usa el mismo ataque | Hay un ataque base y un contador de golpes. | Permitir elegir entre varios ataques sin conceder golpes extra. |
| No se descuenta el daño y se pierden los dados | Ficha transmite tiradas. Mesa propone ataques con objetivo. Hay un historial de dados, un registro compartido y un registro de combate con recorridos distintos. | Reproducir cada vía y reunir la resolución en una entrada consultable. |
| Solo se ven ajustes fijos de PG | Hay atajos individuales y una cantidad editable en la selección de objetivos, inicialmente 5. | Llevar el importe al combatiente que se está mirando. |
| Faltan habilidades de monstruo | El perfil ya contempla una especial, recarga y otros recursos. | Admitir varias habilidades independientes y distinguir rasgos pasivos de acciones. |
| Faltan estadísticas | El bestiario base incluye PG, CA, iniciativa, experiencia y un ataque. El perfil aporta defensas y fases. | Añadir un bloque opcional de características, competencias y salvaciones. |
| Faltan ventajas en pruebas | La tirada rápida selecciona personajes presentes. Las ventajas de ataque del monstruo no resuelven sus pruebas de habilidad. | Permitir elegir el monstruo, la prueba y el motivo de ventaja o desventaja. |
| Falta elegir el sexo | La creación ya guarda nombre, retrato e historia. | Añadir un campo opcional y editable en ese mismo paso. |
| El jugador quiere mover y atacar | Mesa ya permite elegir arma y objetivo en modos interactivos. En mapa, el jugador describe el movimiento y el DM desplaza la pieza. | Dar acceso directo a ambas acciones desde el turno y permitir señalar un destino. |

## Fase 0 · Reproducir la partida antes de corregirla

Preparar dos campañas de prueba. En la primera, usar tres perfiles independientes, un DM, Lara y Bruno. Asignar una ficha a cada jugador. Dejar la segunda campaña sin la asignación de Lara para comprobar el aislamiento. Preparar un encuentro antiguo sin los campos nuevos y conservar una copia intacta.

**Caso base repetible** · Ronda 1, turno de Lara, un ataque disponible, 9 m, espada con +5 y 1d8+3. Ogro visible de CA 11, 17/30 PG, sin cobertura, defensas ni PG temporales. Empezar cada variante desde la misma copia. En pruebas con dados controlados, d20 de 12 y d8 de 5 deben dar 17 al ataque y 8 de daño. En navegador anotar las caras reales.

| Ensayo | Pasos | Qué observar |
| --- | --- | --- |
| 0.1 · Desde Ficha | Tirar sin objetivo y consultar Mesa | Si hay solo un aviso, una tirada consultable o una propuesta. Comprobar que los PG no cambiaron. |
| 0.2 · Desde Mesa | Pulsar **Jugar como**, seleccionar arma y ogro y tirar. Repetir en cada modo. | Si la opción aparece, qué debe aprobar el DM, qué dado recibe, qué se descuenta y en qué registro queda. |
| 0.3 · Desde el DM | Repetir la misma situación con tirada rápida. Después ajustar 12 PG a un único objetivo. | Comparar cálculo, recursos, rótulos y número de pasos. Distinguir objetivo seleccionado de combatiente activo. |
| 0.4 · Recuperación | Interrumpir conexión antes de aprobar y tras aplicar. Recargar, dejar de compartir y volver a compartir. | Separar pérdida del aviso, del registro y del cambio real. Verificar el estado privado del DM y la vista pública por separado. |
| 0.5 · Una ronda | Iniciar ambos relojes por separado, mover, atacar, terminar turno, usar el monstruo y volver a Lara. | Anotar cada vez que alguien pregunta qué hacer, repite una tirada o abandona el combate para localizar un control. |

Registrar por caso la versión, modo, perfiles, precondiciones, pasos, esperado, observado, estado tras recarga y evidencia sin datos personales. Clasificar como defecto reproducido, comportamiento intencional poco claro, función ausente o hipótesis pendiente. Antes de corregir un defecto reproducible, fijarlo en una prueba que falle.

**Salida** · Para cada entrada se sabe si hubo tirada, propuesta, aprobación, aplicación y registro. Si una ruta ya funciona, conservarla y corregir únicamente la parte confusa. No atribuir todos los casos a la misma causa.

## Fase 1 · Que cada ataque tenga un resultado verificable

### 1A · Un cálculo y una decisión por ataque

Reutilizar la validación de propuestas y los cálculos existentes. La misma entrada válida debe producir la misma previsualización para el DM y el mismo cambio al resolver. La vista del jugador usa solo los datos publicados. Evitar cualquier confirmación extra en un ataque asistido normal.

| Entrada | Comportamiento que se debe comprobar |
| --- | --- |
| Ficha, tirada libre | Se identifica como tirada libre. Nunca descuenta PG sin objetivo. Cuando hay turno interactivo, ofrecer **Atacar en Mesa** con la misma arma preseleccionada antes de tirar. |
| Mesa manual | El DM conserva el control. Mostrar una indicación clara de quién aplica el daño. |
| Mesa asistida | Calcular impacto y daño antes de confirmar. El DM ve **Aplicar 8 de daño**, **Ajustar** o **Rechazar**. El jugador ve **Pendiente del DM** hasta recibir la respuesta. |
| Mesa automática | Resolver una sola vez los ataques válidos. Si faltan dados, cambió el objetivo o hace falta criterio del DM, mostrar el motivo y cómo continuar. |
| Tirada rápida del DM | Comparar el cálculo y el registro con los de Mesa bajo las mismas condiciones. |

**Reglas de resolución**

1. Seguir la acción desde la tirada hasta la propuesta, la revisión del DM, el cambio de PG, la confirmación y el registro. Una notificación de dados por sí sola carece de autorización para modificar PG.
2. Comprobar los críticos por condiciones. El jugador calcula los dados adicionales a partir del d20 y su umbral. El DM también comprueba condiciones y proximidad. Si difieren, la cantidad de dados podría no coincidir. Es una hipótesis pendiente de prueba. Si se confirma, conservar las caras válidas y resolver solo las pendientes sin exponer información oculta.
3. Diferenciar **daño antes de defensas**, **daño tras defensas** y **PG perdidos**. Usar el mismo cálculo al ajustar y confirmar. Evitar aplicar una resistencia dos veces. Una corrección del DM conserva el dato original en el detalle privado.

**Prueba de salida** · Con el caso base, el DM ve el resultado sin volver a tirar. Al resolver, el ogro queda en 9 PG. Un segundo ataque se bloquea si se agotaron los ataques permitidos. Probar también un personaje con ataque adicional disponible y un crítico que contabilice una sola vez en estadísticas.

### 1B · Registro y recuperación

El encuentro privado del DM se guarda localmente por campaña. La sesión pública se borra al dejar de compartir. Actualmente, el registro del encuentro se recorta a 35 entradas, el de la sesión a 40 y el historial local de tiradas a 80. Al cerrar el encuentro se vacía su registro. Son ciclos de vida diferentes.

**Decisión propuesta** · Conservar el detalle de las acciones del encuentro activo en el dispositivo del DM hasta su cierre explícito. Mostrar las recientes y permitir consultar las anteriores en el registro actual. Dejar de compartir corta la difusión y mantiene el detalle privado. Volver a compartir publica el estado vigente sin reenviar solicitudes anteriores. El archivo histórico entre encuentros o dispositivos queda fuera de este alcance.

1. Conservar una entrada por ataque identificada por la operación existente. Mostrar atacante, objetivo, arma, d20, modificadores, impacto o fallo, dados de daño, ajustes y resultado aplicado. Enlazar las vistas del registro con el mismo resultado.
2. Dejar el último resultado visible en el panel actual del DM y el detalle en el registro del encuentro incluso tras recargar. El jugador solo recibe información pública. Respetar la configuración de visibilidad de PG, defensas y objetivos ocultos.
3. Reutilizar las reservas y comprobantes de operación. Rechazar, cancelar o reconectar no debe duplicar gastos, PG, estadísticas ni anotaciones.

| Momento de la interrupción | Comportamiento requerido |
| --- | --- |
| Antes de aceptar | Mostrar pendiente. Cancelar o rechazar libera la propuesta sin gastar. Un fallo de ataque ya resuelto sí consume lo que corresponda. |
| Al aprobar | Revalidar campaña, sesión, turno, asignación, objetivo, recursos y cambios que alteren el cálculo. Si cambia el resultado, pedir revisión sin aplicar el importe anterior. |
| Entre la aplicación local y la confirmación pública | Conservar resultado e identificador junto al cambio local. Al reconectar, completar solo la publicación pendiente. Si las copias discrepan y no hay certeza, bloquear ese reintento y ofrecer revisión al DM. |
| Tras confirmar | Un reenvío devuelve el mismo resultado. Una propuesta caducada no vuelve a ejecutarse, aunque ya haya salido del historial visible. |
| Al deshacer | Restaurar únicamente los cambios atribuibles a la operación, marcarla como revertida y conservar su comprobante. Ante conflicto, mostrarlo sin pisar cambios ajenos. |

La escritura local del encuentro y la sincronización remota son independientes. Probar cortes entre ambas. Al cargar, restaurar el detalle y cualquier publicación pendiente desde `combatData.js`. Si falla el guardado, advertir al DM y evitar anunciar un resultado como guardado. Conservar la lectura de registros antiguos de texto.

**Prueba de salida** · Un objetivo con 17 PG, sin defensas ni PG temporales, recibe 8 y queda en 9. Reintentar y recargar mantiene 9 y una sola resolución. Deshacer restaura 17. Probar también fallo, crítico natural y por condición, daño adicional, resistencia, inmunidad, daño cero, pérdida de conexión y dos propuestas simultáneas.

**Prueba de duración** · Superar 40 eventos de sesión y 80 tiradas, recargar y localizar el primer ataque en el encuentro del DM. Repetir tras dejar de compartir. Confirmar que un jugador que se incorpora después no recibe el registro privado.

**Código** · `src/pages/SheetPage.jsx`, `src/components/CombatLink.jsx`, `src/components/CombatDirector.jsx`, `src/utils/combatRules.js`, `src/utils/combatSession.js`, `src/utils/combatIntegrity.js`, `src/context/GameContext.jsx`, `src/pages/CombatPage.jsx`, `src/pages/combat/combatData.js` y `src/utils/rollHistory.js`.

## Fase 2 · Dar al DM dos controles inmediatos

### 2A · Daño y curación exactos

- En la ficha de combate del objetivo, mostrar **Ogro · 17/30 PG** y una fila compacta con **Cantidad**, **Dañar** y **Curar**. Mantener los atajos como opción secundaria. En móvil, usar teclado numérico.
- Reutilizar el mismo control para un objetivo o varios. Indicar **12 a cada uno · 3 objetivos** y mostrar siempre a quién se aplicará. Al cambiar de selección, evitar reutilizar un importe por accidente.
- Mantener el tratamiento actual del daño por tipo. Diferenciar un ajuste directo de PG del daño que aún debe pasar por defensas. Aplicar la operación por la vía existente de cambio de vida y deshacer el grupo completo en un paso.

**Prueba de salida** · Con 17/30 PG, dañar 12 deja 5 y curar 7 deja 12. Comprobar máximo, PG temporales, cero, vacío, negativos, decimales, doble toque, cambio de objetivo y deshacer.

### 2B · Aviso compartido de tiempo

- El reloj de turno se comparte al compartir el combate. Para el reloj de escena ofrecer **Avisar al grupo** en su propio control, incluso fuera de combate. Mantener privados los apuntes del DM.
- Guardar por campaña el identificador de la cuenta atrás, su tipo, el turno o escena, la hora de vencimiento y el tiempo restante si se pausa. Usar una referencia horaria común y sincronizar al iniciar, pausar, reanudar, reiniciar y cancelar. Cada dispositivo pinta el contador localmente.
- Mostrar **Tiempo de turno agotado** o **Terminó el tiempo de la escena** en Mesa y Ficha mediante el aviso común. Dejarlo visible hasta descartarlo o cambiar de turno o escena. Usar texto y un anuncio accesible único al vencer, con sonido o vibración opcionales según preferencias.
- Al recuperar la conexión, comprobar si el vencimiento sigue vigente. Evitar duplicados, avisos de otra campaña o de un turno anterior. Terminar el reloj nunca avanza el turno automáticamente.

**Prueba de salida** · Con dos teléfonos y el DM, cada jugador recibe un aviso por vencimiento con la app abierta, incluso con sonido desactivado. Probar pausa, reinicio, cambio de ronda, pestaña suspendida, reconexión y dejar de compartir. Las notificaciones con la app cerrada quedan fuera de esta primera versión.

**Código** · `src/pages/CombatPage.jsx`, `src/components/DmToolsPanel.jsx`, `src/pages/TablePage.jsx` y `src/context/GameContext.jsx`. Revisar en SQL que solo el DM pueda modificar el reloj compartido.

## Fase 3 · Resolver el turno del jugador desde el teléfono

### 3A · Las acciones al alcance del pulgar

El jugador entra en Mesa con su ficha asignada. Si falta vincularla, mostrar **Jugar como Lara** junto al motivo. Si no es su turno, identificar a quien juega y mantener accesibles las reacciones válidas. Consultar otra ficha no transfiere el control.

- **Tu turno** reúne metros restantes, acción, acción adicional y reacción. Destacar **Mover** y **Atacar** junto al tablero y conservar las demás opciones actuales. Permitir alternar acciones y dividir el movimiento según recursos. Elegir objetivo o medir nunca consume recursos.
- **Atacar** permite elegir un objetivo visible en el tablero o en la lista, escoger el ataque, revisar y tirar. Ambos selectores comparten la misma elección. Mostrar el motivo si no es posible actuar y mantener el resultado de la fase 1.

**Prueba de salida** · Con la ficha vinculada, llegar al selector de ataque en un toque desde el bloque de turno. Comprobar que existe una única selección en el mapa, la lista y la vista ampliada. Tras resolver, conservar el movimiento, los ataques adicionales válidos y la decisión de terminar el turno.

### 3B · Movimiento por destino

| Modo actual | Quién decide | Qué debe hacer el DM |
| --- | --- | --- |
| Manual | El jugador indica el destino al DM | Mover la pieza con los controles actuales |
| Asistida | El jugador confirma un recorrido completo | Aprobar una vez por tramo o rechazar. No arrastrar la pieza otra vez. |
| Automática | El jugador confirma. El controlador del DM valida y aplica el movimiento compatible | Intervenir solo ante excepciones. Si está desconectado, mostrar la espera y no descontar metros. |

- **Mover** permite tocar una casilla, previsualizar ruta, coste y saldo, y confirmar. Mantener 1,5 m por casilla y el terreno existente. Incluir selección por teclado y una alternativa textual. En mapas de imagen sin cuadrícula configurada, conservar la indicación al DM para que mueva la pieza.
- **Autoridad del DM.** En asistida, aprobar un destino válido debe mover la pieza y descontar el recorrido sin arrastrarla otra vez. En automática, resolver únicamente movimientos verificables. En manual, conservar el control del DM. Si hay una incidencia oculta, resolverla desde el lado del DM sin dar pistas durante la previsualización.
- **Sincronización.** Enviar una propuesta con personaje, origen, destino, turno y versión del mapa. Validar asignación, recorrido, ocupación, visibilidad y saldo contra el estado vigente. Si cambió el recorrido o su coste antes de confirmar, pedir una nueva selección. El jugador nunca escribe directamente en el tablero ni recibe trampas o posiciones ocultas.
- **Reglas vigentes** · Reutilizar `movementPath` y `planMove`. No permitir al jugador la opción del DM de colocar sin coste. La ruta pública es una estimación. Si una trampa interrumpe el recorrido, aplicar solo el tramo efectivo y resolver el efecto una vez. El alcance y la línea de visión siguen siendo orientativos.
- **Compatibilidad** · La lista SQL de campos de propuestas es cerrada. Definir y validar los nuevos datos del movimiento antes de emitirlos. Con una versión anterior, mantener el destino descrito al DM. Un cambio de nombre, conexión o decoración que no altera la ruta no debe obligar a repetir el movimiento.

**Prueba de salida** · Con 9 m disponibles, avanzar tres casillas normales, atacar y gastar los 4,5 m restantes. Repetir con terreno difícil, trampa, rechazo, doble toque, objetivo ocultado, cambio de turno, mapa ampliado y reconexión. Comprobar que otro jugador no puede mover la ficha ajena.

**Código** · `src/pages/TablePage.jsx`, `src/components/TacticalBoard.jsx`, `src/components/CombatLink.jsx`, `src/components/CombatDirector.jsx`, `src/utils/tactics.js`, `src/utils/sessionBoard.js` y `src/utils/combatSession.js`. Revisar los campos admitidos en `supabase_combat.sql` y las asignaciones en `supabase_character_assignments.sql`.

## Fase 4 · Hacer jugable el perfil completo de un monstruo

Mantener la creación rápida. En **Editar monstruo**, desplegar los detalles únicamente cuando el DM los necesite. Editar la instancia elegida sin cambiar el bestiario base ni las otras copias. Una plantilla futura debe requerir una acción explícita.

### 4A · Características y pruebas

- **Estadísticas.** Reutilizar PG, CA, iniciativa, velocidad y defensas existentes. Añadir las seis características, competencias, salvaciones y sentidos. Permitir calcular el modificador desde la característica o introducir el total impreso en una aventura. Un total manual sustituye el cálculo. Identificar datos ausentes en fichas antiguas y evitar inventar valores.
- **Pruebas.** En la criatura, abrir **Tirar prueba** y elegir Percepción, Intimidación u otra habilidad. Mostrar el modificador y su origen, modo y motivo. Si posee oído agudo, preguntar si la prueba depende del oído. Una puntuación alta por sí sola no concede ventaja. Registrar las caras, el resultado elegido y el total según las reglas de campaña.
- **Comprobación** · Un total manual de +4 y un d20 de 12 producen 16. Verificar además ventaja y desventaja simultáneas según la edición de la campaña. Las pruebas privadas del DM permanecen privadas.

### 4B · Ataques disponibles

- **Ataques.** Agregar, duplicar, editar y quitar opciones con nombre, tipo, alcance, bonificador, fórmula y tipo de daño. En combate mostrar, por ejemplo, **Garrote · +6 · 2d8+4** y **Jabalina · +6 · 2d6+4**. Elegir una opción y un objetivo, con ajuste puntual antes de tirar. El contador de golpes continúa regulando cuántos se pueden realizar.
- **Comprobación** · Con dos armas y un golpe disponible, usar la primera bloquea el segundo golpe. Con dos golpes autorizados, permitir elegir un arma distinta para cada uno. Cancelar la selección no consume nada. Una fórmula inválida se señala antes de tirar.

### 4C · Habilidades y recursos

- **Habilidades.** Diferenciar rasgos pasivos, acciones y reacciones. Guardar descripción, usos, recarga, CD y salvación cuando correspondan. Mostrar qué está disponible y el motivo de cada bloqueo. Reutilizar los recursos de fase y legendarios. Los efectos narrativos se resuelven con intervención del DM.

**Compatibilidad** · Transformar el ataque y la especial antiguos en las primeras opciones al leerlos. Usar identificadores estables para las opciones y guardar usos por criatura. Revisar duplicación, cambio de fase, transformación, refuerzos, restauración, importación y edición durante el turno. No reiniciar recursos al editar el nombre o la fórmula.

**Prueba de salida** · Dos copias de una criatura con dos armas, una especial con recarga y un rasgo situacional. Usar un arma no concede otro golpe. Gastar una especial no agota la de la otra copia. Comparar Percepción auditiva y visual, Intimidación con total manual, cancelar, deshacer y reabrir un encuentro antiguo.

**Código** · `src/pages/combat/MonsterPanel.jsx`, `src/pages/CombatPage.jsx`, `src/utils/monsterRules.js`, `src/data/dndData.js` y `src/pages/combat/combatData.js`.

## Fase 5 · Sexo del personaje · Independiente

Añadir **Sexo (opcional)** junto al nombre, retrato e historia en la Forja. Propuesta de opciones para validar con jugadores · Sin especificar, Femenino, Masculino y Personalizado. Permitir editar y borrar el dato en la ficha. No condicionar retratos, reglas, atributos ni permisos. Respetar la visibilidad actual de la ficha.

**Prueba de salida** · Crear sin elegir, recuperar borrador, modificar desde la ficha, duplicar, exportar e importar. Una ficha antigua abre con el campo vacío.

**Código** · `src/pages/BuilderPage.jsx`, `src/pages/SheetPage.jsx` y `src/utils/importCharacter.js`.

## Validación y puesta en uso

### Prueba de partida con el grupo

Hacer una ronda sin explicar dónde están los botones. Repetir las tareas de la fase 0 en los mismos dispositivos y comparar pasos, preguntas y usos de controles manuales.

| Tarea | Criterio para darla por resuelta |
| --- | --- |
| Lara juega y Bruno consulta su propia ficha | Solo Lara decide su ataque. Bruno no puede actuar por ella. Los dos distinguen el turno sin animaciones. |
| El DM se distrae durante la tirada | Encuentra objetivo, dados y cambio de PG desde Combate sin pedir repetir la tirada. Para un ataque asistido normal basta una aprobación. |
| El DM corrige la vida y continúa | Introduce 12 en la tarjeta correcta, comprueba el saldo y puede deshacer en un paso. |
| El reloj vence con un jugador en Ficha y otro en Mesa | Cada uno ve un único aviso. Nadie pierde acciones ni cambia de turno. |
| Lara mueve, ataca y vuelve a mover | El DM no arrastra la ficha tras aprobar. La ruta se cobra por recorrido efectivo. |
| El DM alterna armas y usa una habilidad | Resuelve desde la criatura sin abrir su editor. Un cambio de arma no repone recursos. |

### Comprobaciones técnicas

- Ampliar las pruebas de la entrega. Para combate, empezar con `npm test -- src/utils/combatSession.test.js src/utils/combatIntegrity.test.js src/utils/advancedCombat.test.js src/utils/rollHistory.test.js`. Para movimiento incluir `src/utils/tableTools.test.js` y `src/utils/sessionBoard.test.js`. Para identidad usar `src/utils/importCharacter.test.js`. Añadir casos específicos para relojes y monstruos.
- Probar con `npm run dev` a 390 px para jugador, 1440 px para DM y un ancho intermedio. Revisar teclado, foco, lector de pantalla, movimiento reducido, controles táctiles y nombres largos. La acción y el resultado deben entenderse sin animaciones.
- Probar en una campaña ficticia con perfiles independientes. Desconectar durante la aprobación, reconectar y cambiar de campaña. Inspeccionar los datos recibidos por el jugador además de la pantalla. Distinguir una simulación local de una prueba real de Realtime.
- Ejecutar `npm test`, `npm run lint`, `npm run build` y `git diff --check`. Para cambios compartidos, ejecutar `node tools/validate-multiplayer.mjs` con Node 22 o superior y PostgreSQL efímero. Separar la preparación de SQL de cualquier aplicación remota.
- En Supabase, probar como propietario, miembro asignado y miembro sin asignación. Verificar que un jugador no puede modificar PG de un enemigo, mapa o reloj directamente. Cambiar asignación con una propuesta abierta, cerrar sesión y cambiar de campaña. Invalidar destinos, solicitudes y avisos anteriores. Revisar también las reglas de `supabase_user_activity.sql`.
- Para mecánicas nuevas, comprobar edición, reglas de la campaña y fuentes oficiales vigentes. Si un caso depende del criterio de la mesa, explicar la decisión pendiente al DM.

### Si algo falla

Cada entrega debe poder retirarse por separado. Mantener lectura de los datos anteriores y ensayar la actualización en una copia. Si cambia el formato compartido, validar primero la lectura de clientes antiguos y la aceptación de campos en SQL. Activar escrituras nuevas solo cuando ambas partes sean compatibles.

**Bloquean la entrega** · Daño duplicado, pérdida de una ficha, asignación incorrecta, filtración de información privada, imposibilidad de recuperar una operación o de continuar un turno. Ante un fallo, detener la automatización afectada, conservar la copia local y mostrar al DM qué se aplicó antes de volver al control manual. Si el resultado es incierto, reconciliarlo antes de reintentar.

**Cierre de cada entrega** · Registrar casos superados y pendientes, capturas con datos ficticios, resultado de comandos, estado del SQL y pasos para repetir la prueba. Marcar por separado código, navegador, PostgreSQL temporal y Realtime. Una simulación local no acredita una partida remota.
