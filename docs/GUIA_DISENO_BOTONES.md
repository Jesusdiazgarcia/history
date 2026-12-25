# Guía de diseño de botones

Death & Plays usa los botones para comunicar la intención de una acción. La jerarquía viene del color, el texto y el estado; no de añadir bordes dorados, sombras o efectos a cada control. La interfaz conserva su paleta y su tono de fantasía medieval oscura con una presentación sobria.

## Variantes

Usa las clases compartidas de `src/index.css`. Mantén una sola acción primaria por bloque o grupo de controles.

| Variante | Clases | Cuándo usarla |
| --- | --- | --- |
| Principal | `action-button action-button--primary` | La acción que hace avanzar el flujo: publicar una escena, abrir el combate o confirmar el paso principal. |
| Secundaria | `action-button action-button--secondary` | Una alternativa útil que necesita una superficie discreta, sin competir con la acción principal. |
| Discreta | `action-button action-button--quiet` | Volver, abrir una vista, revelar una pista, consultar ayuda o ejecutar una acción auxiliar. El fondo aparece al interactuar. |
| Conmutador | `action-button action-button--toggle` | Un ajuste reversible que permanece activado o desactivado. Debe incluir `aria-pressed` con su estado real. |
| Peligro | `action-button action-button--danger` | Una acción que causa daño, retira contenido compartido o descarta algo. Usa `ConfirmDialog` cuando el efecto sea irreversible. |
| Positiva | `action-button action-button--positive` | Curar, restaurar o repartir una recompensa. Reserva el color semántico para ese resultado. |
| Solo icono | Añade `action-button--icon` a discreta o conmutador | Deshacer u otra herramienta compacta. Incluye siempre `aria-label` y, si cabe, `title`. |

`action-button--compact` solo reduce el relleno horizontal en barras estrechas; conserva los 44 px de alto y se combina con la variante semántica.

## Reglas de uso

- El texto empieza con un verbo concreto: «Publicar escena», «Revelar pista», «Deshacer».
- No uses el color como única señal. Conserva un texto o nombre accesible que explique qué hace el control.
- Los botones mantienen al menos 44 px de alto, foco visible y un estado deshabilitado legible.
- En móvil, prioriza el tamaño táctil y deja que la acción principal ocupe el ancho disponible cuando el contexto lo necesite. En herramientas del DM para escritorio, agrupa las acciones discretas y deja una sola acción principal destacada.
- Para estados persistentes, comunica el estado con `aria-pressed`; no cambies solo el color.
- Evita aplicar la variante principal a varias acciones vecinas, añadir adornos sin significado o convertir enlaces de navegación en acciones peligrosas.
- Respeta los estilos de tema y movimiento reducido. No fijes colores hexadecimales dentro de cada página.

## Ejemplos

```jsx
<button className="action-button action-button--primary" type="button">
  Publicar escena
</button>

<button className="action-button action-button--quiet" type="button">
  Vista jugador
</button>

<button
  className="action-button action-button--toggle"
  type="button"
  aria-pressed={sharing}
  onClick={toggleSharing}
>
  {sharing ? 'Dejar de compartir' : 'Compartir combate'}
</button>

<button className="action-button action-button--danger" type="button">
  Retirar escena pública
</button>
```

## Aplicación actual

La base compartida ya se usa en las acciones clave del modo Director y de la mesa de combate: publicar o abrir combate, controles de daño y curación, conmutadores de enfoque y publicación, y acciones auxiliares del menú. Al pulir otra pantalla, usa estas variantes si expresan la misma intención; conserva un patrón local cuando represente una selección, un enlace o un componente especializado.
