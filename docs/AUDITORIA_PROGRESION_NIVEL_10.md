# Auditoría de progresión D&D 2024 · niveles 1 a 10

**Estado:** auditoría y corrección parcial verificada con pruebas automáticas. No se afirma que el sistema esté libre de errores: las limitaciones y los rasgos pendientes están enumerados al final.

**Fecha:** 22 de diciembre de 2026
**Alcance:** 12 clases, 48 subclases, niveles 1–10, multiclase y puntos de integración ficha / grimorio / combate / DM.

## 1. Fuentes utilizadas

- D&D Beyond · Free Rules 2024: <https://www.dndbeyond.com/sources/dnd/br-2024> y <https://www.dndbeyond.com/sources/dnd/br-2024/character-classes>
- D&D Beyond · SRD: <https://www.dndbeyond.com/srd> (SRD 5.2 / CC-BY-4.0)
- Player's Handbook 2024 (referencia de reglas de clases, subclases y conjuros; no se reprodujo texto extenso).
- Referencias estructuradas de contraste descargadas temporalmente fuera del repositorio desde `yorkbot/dnd-2024-player-references` (`classes/<clase>.md`). Se usaron como comprobación secundaria, no como fuente oficial.
- Documentación interna del proyecto: `AGENTS.md`, pruebas y código de `src/` (no se usaron credenciales ni campañas reales).

## 2. Reglas investigadas y contrastadas

- Niveles de clase y nivel total; competencia por nivel total; dados de golpe por clase.
- Mejoras de característica por nivel de clase (incluido Guerrero 6/14 y Pícaro 10).
- Subclase obligatoria en nivel 3 de cada clase; compatibilidad con subclases antiguas y con fichas cuyo nivel de clase no coincide con el nivel total.
- Recursos de clase y subclase en niveles 1–10: Furia, Inspiración bárdica, Puntos de concentración, Canalizar Divinidad, Imposición de manos, Forma salvaje, Marca del cazador, Astucia mágica, Puntos de hechicería, Hechicería innata, Restauración mágica, Segundo aliento, Acción súbita, Indomable, dados de superioridad, dados psiónicos, luz curativa, pasos feéricos, suerte del Oscuro, golpe aterrador, etc.
- Fórmulas y duración de rasgos de subclase en niveles 3–10: Frenesí, Furia divina, Guerrero de los dioses, Vitalidad del árbol, Fuerza vital, opciones de Corazón Salvaje, Golpes temibles, Golpe aterrador, Dread Ambusher, Portento, Protección arcana, hojas psíquicas, etc.
- Reglas de multiclase: espacios de lanzador compartidos, medio lanzador redondeando hacia arriba, terciario redondeando hacia abajo, pacto separado, preparación por clase y aptitud mágica por conjuro.
- Reglas de descanso y recuperación, gasto único de recursos, límites de objetivos y requisitos de estado (Furia, Concentración, Incapacitado, maltrecho).

## 3. Errores encontrados

| # | Problema | Archivo(s) | Efecto |
|---|----------|------------|--------|
| 1 | El Aura de Protección del Paladín nivel 6 no se sumaba a salvaciones. | `character.js`, `statBreakdown.js` | Jugador y aliados perdían +CAR en salvaciones. |
| 2 | Aprendiz de todo no se aplicaba a habilidades sin competencia. | `character.js`, `statBreakdown.js` | Bardo nivel 2+ no sumaba medio bonificador de competencia. |
| 3 | Faltaban bonificaciones de velocidad de Bárbaro 5, Explorador 6 y Monje 2–10. | `character.js`, `progression.js` | Velocidad y cambios de nivel mostrados incorrectamente. |
| 4 | Draconic Resilience / Danza usaban un mínimo `10+DES` al calcular CA, incluso con CAR negativa. | `character.js` | CA superior a la regla 2024. |
| 5 | La CA automática no se recalculaba correctamente al subir de nivel y la vista previa no reflejaba todos los casos de ASI. | `levelUp.js` | Ficha y subida podían mostrar CA antigua. |
| 6 | Cambiar de subclase no limpiaba efectos temporales de la subclase anterior. | `levelUp.js` | Efectos de Furia, Arma sagrada, estrellas o inspiración podían quedar activos. |
| 7 | Los contadores de recursos de clase podían quitarse y volver a crearse con usos llenos. | `ClassResources.jsx` | Recuperación gratuita de recursos. |
| 8 | Fuerza vital usaba `2d6`/`3d6` sin bonificador de daño de Furia; Vitalidad del árbol y Corazón Salvaje duraban 10 minutos en lugar de 1 minuto. | `subclassActions.js` | Daño y duración incorrectos. |
| 9 | Golpe aterrador del Acechador de las Sombras usaba `3d6` en nivel 11+ en lugar de `2d8`. | `subclassActions.js` | Daño incorrecto a partir de nivel 11. |
| 10 | Golpes temibles del Errante Feérico no limitaba el uso por criatura y turno. | `subclassActions.js` | Daño repetible contra el mismo objetivo en el mismo turno. |
| 11 | Furia divina, Frenesí y Fuerza vital no exigían estar en Furia. | `subclassActions.js` | Rasgos activables sin cumplir el requisito. |
| 12 | Guerrero de los dioses permitía declarar más d12 de los disponibles. | `subclassActions.js` | Gasto inválido o mensaje confuso. |
| 13 | `spellStats` usaba una única aptitud mágica para todas las clases multiclase. | `character.js`, `combatSession.js`, `CombatLink.jsx` | CD y ataque incorrectos en personajes Mago/Clérigo/Brujo, etc. |
| 14 | El seguimiento de uso por objetivo (Golpes temibles) provocaba un `ReferenceError` en `actionPlan`. | `subclassActions.js` | Se detectó y corrigió durante las pruebas de regresión. |
| 15 | Varias descripciones de progresión no mostraban rasgos reales de subclase en niveles 6–10. | `classAdvances.js` | El jugador no identificaba qué obtenía al subir de nivel. |

## 4. Correcciones realizadas

- **Salvaciones y habilidades:** `paladinAuraBonus`, `auraSaveBonus` y `saveTotal(char, key, allies)` aplican un único bonificador de aura, no acumulable, mínimo +1, desactivado con Incapacitado/muerto. `jackOfAllTradesBonus` se suma solo a habilidades sin competencia; `statBreakdown.js` muestra ambos.
- **Velocidad y CA:** `classSpeedBonus` y `effectiveSpeed` aplican Bárbaro 5 (+3 m sin armadura pesada), Explorador 6 (+3 m sin armadura pesada) y Monje 2–10 (+3/4,5/6 m sin armadura ni escudo). `computeArmorAc` elige el máximo entre defensas reales y no fuerza un suelo `10+DES` en Draconic/Danza.
- **Subida de nivel:** `levelUp.js` recalcula la CA automática con los valores posteriores, incluye ASI, y limpia `subclassEffects`, inspiración de combate, protección arcana, portentos, último rasgo y turno de rasgo al cambiar de subclase. `progression.js` anuncia cambios de velocidad.
- **Rasgos de subclase:** Frenesí usa d6 iguales al daño de Furia; Fuerza vital `1d6 + daño de Furia`; Vitalidad del árbol y opciones de Corazón Salvaje duran 1 minuto (10 rondas); Gloom Stalker `2d6`/`2d8`; Errante Feérico limita por objetivo y turno; Furia divina/Frenesí/Fuerza vital exigen Furia; Guerrero de los dioses limita la variable al máximo real (`4/5/6/7` según nivel).
- **Multiclase y conjuros:** `castingAbilityForSpell`, `castingModifier`, `spellStats(char, spell)` y `getAttackBonus(character, attack, spell)` usan la aptitude de la clase propietaria del conjuro. `spellStats(char)` sin conjuro mantiene la firma y el resultado anteriores. `combatSession.js` y `CombatLink.jsx` usan la CD por conjuro.
- **Recursos y progresión:** `ClassResources.jsx` impide eliminar contadores de clase elegibles; `classAdvances.js` añade rasgos reales de subclase para niveles 6–10, Adepto de rituales, Metabolismo asombroso, Metamagia y aumentos de Enemigo predilecto.
- **Pruebas:** se añadió una matriz paramétrica de 480 escenarios (48 subclases × 10 niveles) y 13 pruebas de regresión.
- **Reacciones y modificadores contextuales:** `resolveSubclassAction` devuelve un `modifier` estructurado cuando recibe `roll`, `damage`, `choice` o `mode`; `subclassReactions.js` detecta opciones válidas según evento y recurso. Se integran en la ficha (resultado de tirada y panel de rasgos), en la tirada rápida de mesa y en los impactos pendientes de enemigos contra héroes (`Palabras cortantes`, `Campo protector`, `Golpe guiado`, `Ataque de precisión`, `Torcer la suerte`, `Suerte del Oscuro`, `Restaurar el equilibrio` antes de tirar, `Bastión de la ley` y `Yo ilusorio`). El gasto de recurso, la reacción y el resultado se actualizan en la ficha y en la mesa; sin contexto se conserva el comportamiento anterior de solo mensaje.

## 5. Habilidades automatizadas (verificadas con pruebas unitarias)

- Cálculo y gasto de recursos de clase/subclase: Furia, Inspiración bárdica, Puntos de concentración, Canalizar Divinidad, Puntos de hechicería, dados psiónicos, luz curativa, pasos feéricos, suerte del Oscuro, golpe aterrador, dados de superioridad, etc.
- Acciones de subclase con tirada, objetivo, gasto único, dificultad y efecto: daño, curación, PG temporales, inspiración, portentos, formas, voto, arma sagrada, oleaje, constelaciones, hojas psíquicas, maniobras de daño, protección arcana al lanzar abjuraciones, etc.
- Requisitos de estado: Furia activa en rasgos que la exigen, objetivo válido/vivo, objetivo no curado por encima del máximo, recursos suficientes, concentración para Oscuridad, límite por turno y por objetivo.
- Duración por tiempo de juego: `advanceFeatures` descuenta rondas y elimina efectos caducados; nunca usa el reloj real.
- Progresión y transiciones nivel 1–10: PG por dado de clase y Constitución, dado de golpe, competencia, espacios de conjuro por clase, subclase en nivel 3, ASI por nivel de clase, recursos máximos y dados, dados psiónicos y dados de superioridad.
- Modificadores contextuales: `subclassReactions.test.js` verifica disponibilidad por evento, restricción a tirada propia/ajena, consumo de recursos, resta a ataque y daño, suma fija o por dado, reducción con mínimo de 1, anulación de impacto, anulación de ventaja/desventaja y recálculo de impacto.

## 6. Habilidades que requieren decisión del jugador

- Elección de subclase en nivel 3, ASI/dote, pericias y estilos de combate. El asistente exige estas decisiones y las guarda al confirmar.
- Elección de conjuros preparados y trucos; cambios de preparación en descanso. El asistente exige los conjuros y trucos nuevos de cada nivel de clase según el catálogo disponible y conserva los anteriores.
- Elección de maniobras del Maestro de Batalla, invocaciones del Brujo y opciones de metamagia del Hechicero: el asistente obliga a elegir las cantidades nuevas y valida los prerrequisitos de invocaciones.
- Elecciones de opciones de subclase: técnica de Cazador, opción de Tácticas defensivas, espíritu de Aspecto salvaje, opción de Arma sagrada/Voto de enemistad, elemento de Sintonía elemental, etc.
- Activación de reacciones opcionales: Destello protector, Represalia, Mente indomable, Paso brumoso de huida, etc., según el acontecimiento válido. Las reacciones con integración automática actual (Palabras cortantes, Campo protector, Golpe guiado, Ataque de precisión, Torcer la suerte, Suerte del Oscuro, Restaurar el equilibrio, Bastión de la ley y Yo ilusorio) se ofrecen como botón cuando el evento y el recurso lo permiten.
- Uso de habilidades narrativas o de exploración (Umbral Sight, Orador de la naturaleza, Infiltración, etc.).

## 7. Habilidades que requieren intervención del DM

- Aplicación de condiciones y efectos fuera de las acciones estandarizadas (miedo, encantamiento, derribo, empujón, restricciones, ilusiones, invisibilidad).
- Validación de cobertura, oscuridad/luz tenue, distancias, línea de visión, aliados dentro del aura y enemigos marcados.
- Resolución de reacciones declaradas después de ver una tirada, tiradas de ataque de aliados, salvaciones grupales, daño recibido y pérdida de concentración. En la mesa compartida remota, las propuestas de jugador (`CombatLink`/`CombatDirector`) todavía no ofrecen los modificadores de subclase; el DM debe resolverlos desde la mesa o la ficha.
- Conjuros de subclase ausentes del catálogo integrado (por ejemplo, Guiding Bolt, Moonbeam, Aid, Spirit Guardians, etc.) y efectos que el catálogo no modela mecánicamente.
- Interpretación de resultados narrativos y de la tabla de Magia Salvaje.

## 8. Pruebas ejecutadas

- `npm test`: **70 archivos, 1031 pruebas superadas, 0 fallidas**.
  - `src/utils/progressionLevel10.test.js`: **481 pruebas** (1 cobertura + 480 escenarios: 12 clases × 4 subclases × niveles 1–10).
  - `src/utils/progressionRegressions.test.js`: **13 pruebas de regresión**.
  - `src/utils/subclassReactions.test.js`: **10 pruebas nuevas** de modificadores contextuales.
  - Pruebas anteriores: **500** (incluida la genérica de subclases, adaptada para exigir Furia en lugar de debilitarla).
- `npm run lint`: **ESLint sin errores** (exit 0).
- `npm run build`: **compilación correcta** (exit 0; aviso existente de tamaño de chunks).
- `git diff --check`: **sin errores** (solo avisos de fin de línea CRLF/LF de Git).
- `node tools/validate-multiplayer.mjs`: **24 correctas, 0 fallidas**.
- Línea base inicial: 500 pruebas y 24 comprobaciones multijugador antes de esta fase.

### Validación de progresión en navegador (Chromium, sesión privada)

Se usó el servidor Vite local (`http://127.0.0.1:5173/`) y una pestaña privada de Chromium con tres fichas temporales en `localStorage`: Bardo 2 con 900 PX, Bardo 3 con 2700 PX y Clérigo 5 con 14 000 PX. El perfil principal no se modificó; la pestaña privada se cerró al terminar.

- **2 → 3 (elección obligatoria de subclase):** el botón «Subir nivel» se activó con teclado (foco + barra espaciadora) y abrió el diálogo nativo «Subir a nivel 3». «Confirmar Bardo 3» estuvo deshabilitado hasta elegir una subclase. Se abrió «Tirar d8» y se canceló con Escape: el diálogo de dados se cerró, el asistente siguió abierto, se mantuvo «Valor fijo» y la subclase seleccionada no se perdió. Cerrar con la X, con «Cancelar» y con Escape no cambió nivel, clase, PG ni dados de golpe. Al elegir «Colegio del Conocimiento» con el teclado y confirmar, se guardó nivel 3, clase `Bardo (Colegio del Conocimiento) 3`, PG 17 → 24, dados 2d8 → 3d8 e historial `Nv. 3 · Bardo 3 · Colegio del Conocimiento · +7 PG · Subclase de Bardo · Conjuros de nivel 2`. La celebración mostró +7 PG, +1 d8, subclase y espacios de nivel 1 y 2. Tras recargar, los datos y la interfaz conservaron el nivel 3.
- **3 → 4 (mejora obligatoria):** el asistente «Subir a nivel 4» mostró «+2 a uno», «+1 a dos», «Dote» y «Omitir», con «Confirmar Bardo 4» deshabilitado y el mensaje «Elige una mejora, una dote u omitir antes de confirmar». Cancelar tras elegir +2 no guardó cambios. Al seleccionar +2 a CAR (16 → 18) y confirmar, se guardó nivel 4, CAR 18, PG 24 → 31, dados 3d8 → 4d8 e historial con `CAR 18`; tras recargar se mantuvieron clase, atributos, PG, dados e historial.
- **5 → 6 (rasgo de subclase y dado de golpe):** el asistente «Subir a nivel 6» mostró «Bendición del dios de la guerra» y espacios de nivel 1, 2 y 3. En «Tirar d8» se usaron dados físicos con resultado 8: el asistente mostró «Salió 8 · +10 PG» y PG máximos 38 → 48 (en lugar de +7 fijos). Al confirmar quedó nivel 6, `Clérigo (Dominio de la Guerra) 6`, PG 48/48, dados 6d8 e historial con la Bendición; tras recargar se mantuvieron los datos. Al abrir «Rasgos de subclase» después de recargar solo aparecieron «Golpe guiado» y «Sacerdote de guerra»; «Bendición del dios de la guerra» figuró en el asistente, la celebración y el historial, pero no como acción resuelta en la ficha (coincide con la limitación 4).
- **Teclado:** Tab recorrió los controles dentro del asistente y, desde el último control habilitado («Cancelar»), volvió al primero («Cerrar asistente de nivel»). Espacio abrió el asistente, marcó la subclase y confirmó. Con el desplegable `AppSelect` abierto, Escape cerró solo el desplegable y mantuvo el asistente; un segundo Escape cerró el asistente. En estas pruebas, Enter no activó los botones enfocados (sí lo hizo Espacio) y, al cerrar el asistente, el foco quedó en `body` en lugar de volver al botón «Subir nivel»; queda pendiente revisar si el primer caso es del entorno de prueba o del manejo de teclado de la app.
- **Tamaños y desbordamiento horizontal:**
  - **1440 × 900:** ficha con `scrollWidth` 1434 ≤ 1440; asistente de 528 × 847 px en x 456, y 26, sin desbordamiento horizontal ni vertical del diálogo.
  - **768 × 900:** ficha con `scrollWidth` 762 ≤ 768; sección Progreso de 705 px en x 29; asistente de 528 × 847 px en x 120, y 26, sin desbordamiento; pie con «Cancelar» y «Confirmar» visibles.
  - **390 × 844:** ficha con `scrollWidth` 384 ≤ 390; sección Progreso de 327 px en x 29; asistente de 371 × 795 px en x 10, y 25, sin desbordamiento horizontal; las cuatro opciones de subclase midieron 332 px de ancho con borde derecho máximo 358 px y el pie con ambos botones quedó visible en y 767.

### Cobertura de las 480 pruebas

Cada escenario comprueba, con valores esperados independientes:

- Niveles 1–2: la subclase no existe, no se puede elegir y no se conceden conjuros de subclase.
- Recursos de clase y subclase: nombre, máximo exacto, dado exacto y descanso (corto/largo) en cada nivel.
- Subclase en nivel 3: selección, elección pendiente resuelta, conjuros concedidos presentes en el catálogo y siempre preparados sin mutar la lista del jugador.
- Dados y parámetros de acciones representativas de subclase: Frenesí, Fuerza vital, Vitalidad del árbol, Furia divina, Guerrero de los dioses, Golpes temibles, Golpe aterrador, Maniobra de daño, Manos de Misericordia, Estallido elemental, Golpe de danza, Resplandor del alba, Preservar la vida, Arma sagrada, Golpe psiónico, Hojas psíquicas, etc.
- Bloqueo de acciones que requieren Furia sin Furia y permiso con Furia activa.
- Transición nivel anterior → nivel actual: PG ganados, PG actuales, dado de golpe, clase/subclase, ASI y recursos no creados ni gastados por la transición.

## 9. Resultados obtenidos

- Las 12 clases y las 48 subclases tienen escenarios de progresión de nivel 1 a 10.
- Los cálculos de recursos, PG, competencia, CA automática, velocidad, aura, Aprendiz de todo y aptitud mágica multiclase están cubiertos por pruebas.
- Las correcciones se reflejan en la ficha (`character.js`, `statBreakdown.js`), el asistente de nivel (`levelUp.js`), los rasgos de subclase (`subclassActions.js`), el grimorio/combate (`subclassSpells.js`, `combatSession.js`, `CombatLink.jsx`) y el panel de recursos (`ClassResources.jsx`).
- El servidor Vite arrancó y se registró la vista previa; Inicio y Forja cargaron sin desbordamiento horizontal a 390 px y 768 px.
- La validación multijugador existente sigue pasando sin cambios en su contrato.
- **Comprobación real en navegador (Chromium, sesión privada):** con personajes de prueba de nivel 6–10 se verificó en `/hoja/test-cleric` que tras la tirada de Maza aparece el panel «Modificador para Maza», que aplicar Golpe guiado oculta el panel, gasta Canalizar Divinidad de 3/3 a 2/3 y persiste el cambio en `localStorage`. En `/combate` se comprobó un impacto pendiente de Goblin contra Mago Prueba con las opciones de Sorcerer, Bardo, Guerrero Psiónico y Mago Ilusionista: Torcer la suerte redujo el ataque de 16 a 14 y gastó 1 punto de Hechicería (6→5); Campo protector redujo el daño de 6 a 2; Palabras cortantes lo redujo de 2 a 1; Yo ilusorio lo dejó en 0 y gastó su uso (1→0); al resolver, el Mago conservó 56/56 PG. En la tirada rápida de mesa, Golpe guiado convirtió un fallo 14 en impacto 24 contra CA 15, aplicó 8 de daño al Goblin y gastó Canalizar Divinidad de 2/3 a 1/3. La mesa se revisó a 390 px sin desbordamiento horizontal (`scrollWidth 384 <= 390`).

## 10. Limitaciones y errores pendientes

1. **Validación visual en navegador parcial:** se comprobó en Chromium (sesión privada) la progresión 2→3 con elección de subclase, 3→4 con mejora obligatoria y 5→6 con tirada de dado de golpe, en 1440, 768 y 390 px, con teclado (Tab, Espacio, Escape), cancelaciones y guardado tras recargar; también se comprobaron reacciones de nivel 6–10 en ficha y mesa y la mesa a 390 px. Quedan pendientes los flujos de las otras 45 subclases, la comprobación de Enter y del retorno de foco al cerrar el asistente, la navegación completa por teclado de todas las pantallas y la recarga tras cada reacción. La interfaz real debe seguir revisándose antes de dar la fase 9 por cerrada.
2. **Elecciones obligatorias:** estilos de combate, maniobras, invocaciones, metamagia, pericias, elecciones de orden de Clérigo/Druida, trucos y conjuros de clase ahora bloquean la confirmación hasta completarse y no preseleccionan opciones. Los requisitos se aplican de forma incremental por nivel de clase para no exigir retroactivamente decisiones de niveles pasados en fichas antiguas; las opciones de conjuros se limitan a las disponibles en el catálogo integrado. Queda fuera la elección de conjuros de subclase o de opciones narrativas de subclase.
3. **Reacciones y modificadores de tirada (parcial):** `Palabras cortantes`, `Golpe guiado`, `Campo protector`, `Ataque de precisión`, `Torcer la suerte`, `Suerte del Oscuro`, `Restaurar el equilibrio` (antes de tirar en ficha y tirada rápida), `Bastión de la ley` y `Yo ilusorio` ya modifican la tirada o el daño en ficha, tirada rápida y golpes pendientes de enemigos contra héroes. Quedan fuera: las propuestas de ataque de jugador de la mesa compartida remota (`CombatLink`/`CombatDirector`), las salvaciones de monstruos con `SavePrompt` y rasgos como Destello protector, Represalia o Mente indomable, que aún no se ofrecen como reacción automática. En el panel de rasgos de la ficha, los modificadores sobre tiradas o daño ajenos requieren introducir el total o daño objetivo.
4. **Rasgos ausentes o parciales en niveles 3–10:** entre otros, Mente indomable, Represalia, Ramas del árbol, Foco fanático, Presencia fervorosa, Descubrimientos mágicos, Manto de majestad, Beguiling Magic, Suerte del Oscuro pasivo, Misty Escape, Defensas seductoras, Disciple of Life, Sanador bendito, Trasposición embaucadora, Bendición del dios de la guerra, Recuperación natural, Amparo de la naturaleza, Forma circular mejorada, Paso de luz lunar, Afinidad acuática/Paso de tormenta, Presagio cósmico, Tácticas defensivas, Entrenamiento excepcional, Retorcer encanto, Mente férrea, Dread Ambusher (velocidad), Umbral Sight, Estilo de combate adicional, Guerrero heroico, Conocer al enemigo, Magia de guerra, Golpe arcano, Adepto telequinético, Mente protegida, Afinidad elemental, Torcer la suerte en mesa, Hechicería psiónica/Defensas psíquicas, Bastión de la ley automático, Projected Ward, Spell Breaker, Expert Divination, Third Eye, Phantasmal Creatures, Esculpir conjuros automático, Derribar/Empujar/Aturdir de Mano Abierta, Paso sombrío, Toque del médico, Estallido y afinidad de Elementos, Aura de devoción, Vengador implacable, Aura de amparo, Aura de alacridad, Peerless Athlete, Manos rápidas/Pericia de Ladrón, herramientas de Asesino, Infiltración, Mano de mago legerdemain, Emboscada mágica, Hojas del alma, etc.
5. **Conjuros de subclase en el catálogo integrado:** el catálogo solo contiene 20 conjuros; las concesiones automáticas incluyen los subconjuntos disponibles, pero faltan muchos conjuros siempre preparados de las listas 2024 (Aid, Guiding Bolt, Moonbeam, Spirit Guardians, etc.).
6. **Mecánicas de transformación y compañeros:** Forma salvaje, compañero primigenio y formas lunares tienen acciones/recursos, pero no todas las estadísticas de la bestia, resistencias, concentración y restricciones de lanzamiento se recalculan en la ficha.
7. **Cambio de subclase en fichas antiguas:** se limpian los efectos temporales, pero no se descuenta automáticamente el bono de PG de Linaje Dracónido si un personaje antiguo cambia de subclase; conviene revisar ese caso con una migración explícita.
8. **Cobertura de pruebas:** las 480 pruebas paramétricas, las 10 de modificadores contextuales y las de regresión validan progresión, recursos y varios rasgos representativos; no sustituyen las pruebas de interacción real en navegador ni cubren todas las reacciones de todas las subclases.

## 11. Recomendaciones para continuar desde nivel 11

- Completar los rasgos de nivel 11–20 y sus decisiones (especialmente mejoras de dados psiónicos, dados de superioridad, Golpe brutal, conjuros de nivel 6+, etc.) con nuevas pruebas paramétricas 48 × niveles 11–20.
- Implementar un registro obligatorio de elecciones de clase/subclase (maniobras, invocaciones, metamagia, estilos, pericias, conjuros) con compatibilidad para fichas antiguas.
- Extender `modifierOptionsFor`/`resolveSubclassAction` a las propuestas de jugador de la mesa compartida remota (`CombatLink`/`CombatDirector`) y a las salvaciones de monstruos, e incorporar Destello protector, Represalia y Mente indomable con pruebas de integración.
- Ampliar el catálogo de conjuros y vincular las listas siempre preparadas de cada subclase a la fuente 2024.
- Completar las transformaciones (Forma salvaje, compañero, Formas estelares) y las resistencias/inmunidades automáticas.
- Ampliar la validación en navegador a las 48 subclases y a las pantallas de campaña/mesa compartida en 390, 768 y 1440 px, y revisar la activación con Enter y el retorno de foco del asistente de nivel antes de considerar estable la campaña 1–10.

## 12. Tabla de cobertura por subclase

Leyenda de columnas por banda: 🟢 = transición, recursos, desbloqueos y pruebas paramétricas de esa banda cubiertos; 🟡 = parcial (faltan rasgos o automatización); 🔴 = error pendiente; ⚪ = sin verificar. La columna **Estado** resume la subclase completa: todas quedan en 🟡 porque, aunque la progresión y el gasto de recursos están verificados, faltan rasgos y la validación real en navegador de todos los flujos.

| Clase | Subclase | Niveles 1–3 | Niveles 4–5 | Niveles 6–8 | Niveles 9–10 | Estado |
|---|---|---:|---:|---:|---:|---|
| Bárbaro | Senda del Berserker | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Bárbaro | Senda del Corazón Salvaje | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Bárbaro | Senda del Árbol del Mundo | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Bárbaro | Senda del Fanático | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Bardo | Colegio del Conocimiento | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Bardo | Colegio del Valor | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Bardo | Colegio de la Danza | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Bardo | Colegio del Glamour | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Brujo | El Infernal | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Brujo | El Celestial | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Brujo | El Archifey | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Brujo | El Gran Antiguo | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Clérigo | Dominio de la Vida | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Clérigo | Dominio de la Luz | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Clérigo | Dominio del Engaño | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Clérigo | Dominio de la Guerra | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Druida | Círculo de la Tierra | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Druida | Círculo de la Luna | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Druida | Círculo del Mar | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Druida | Círculo de las Estrellas | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Explorador | Cazador | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Explorador | Señor de las Bestias | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Explorador | Errante Feérico | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Explorador | Acechador de las Sombras | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Guerrero | Campeón | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Guerrero | Maestro de Batalla | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Guerrero | Caballero Arcano | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Guerrero | Guerrero Psiónico | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Hechicero | Linaje Dracónido | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Hechicero | Magia Salvaje | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Hechicero | Hechicería Aberrante | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Hechicero | Hechicería Mecánica | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Mago | Escuela de Evocación | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Mago | Escuela de Abjuración | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Mago | Escuela de Adivinación | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Mago | Escuela de Ilusión | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Monje | Camino de la Mano Abierta | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Monje | Camino de la Sombra | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Monje | Camino de la Misericordia | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Monje | Camino de los Elementos | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Paladín | Juramento de Devoción | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Paladín | Juramento de Venganza | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Paladín | Juramento de los Antiguos | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Paladín | Juramento de Gloria | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Pícaro | Ladrón | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Pícaro | Asesino | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Pícaro | Bribón Arcano | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
| Pícaro | Cuchillo del Alma | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 |
