# Death & Plays — identidad

## Idea

**Espada, calavera y alas, dentro de un dado.** El isótopo es un escudo con forma de d20 (hexágono)
y el emblema adentro: una espada vertical con calavera de pomo y alas de dragón como guarda.
La espada manda: se lee primero la silueta. La calavera pone el tono, las alas traen al dragón y el
hexágono dice "juego de rol". Las alas tienen brazo, garra y dos huesos en oro oscuro (`#a9742c`).

## Sistema

| Parte | Qué es | Archivo |
|---|---|---|
| **Isótopo** | Escudo dado con el emblema. Va solo, sin texto. | `death-and-plays-isotipo.svg` |
| **Logotipo** | Solo el nombre, en Cinzel 700 trazado a curvas. | `death-and-plays-logotipo.svg` |
| **Logo horizontal** | Isótopo a la izquierda, logotipo a la derecha. Uso principal. | `death-and-plays-logo-horizontal.svg` |
| **Logo vertical** | Isótopo arriba, logotipo abajo. Para espacios angostos. | `death-and-plays-logo-vertical.svg` |
| **Ícono** | Isótopo sobre placa `#11151f`, radio 22 %. Para app y favicon. | `death-and-plays-icon.svg` |

Cada pieza tiene versión en negro para fondos claros: `-negro.svg`. El isótopo también tiene
versión en blanco: `-blanco.svg`.

## Archivos

| Archivo | Uso |
|---|---|
| `death-and-plays-isotipo.svg` | Marca sola, oro, sobre fondos oscuros. |
| `death-and-plays-isotipo-negro.svg` | Una tinta, para fondos claros. |
| `death-and-plays-isotipo-blanco.svg` | Una tinta, para fotos y fondos con textura. |
| `death-and-plays-logotipo.svg` | Solo el nombre. Letras `#f8fafc`, **&** en oro. |
| `death-and-plays-logo-horizontal.svg` | Uso principal. |
| `death-and-plays-logo-vertical.svg` | Versión apilada. |
| `death-and-plays-icon.svg` | Ícono de app 512×512. |
| `death-and-plays-symbol-gold.svg` | El emblema suelto (espada, calavera, alas), sin escudo. |
| `death-and-plays-symbol-black.svg` / `-white.svg` | El emblema suelto en una tinta. |
| `death-and-plays-symbol-small.svg` | Solo la calavera, para 16 px. |
| `badge-die.svg` | Fuente del isótopo (el escudo sin nombre). |
| `badge-shield.svg` | Escudo clásico, alternativa descartada. |
| `-v1.svg` en escudos | Versión anterior, guardada para comparar. |
| `renders/` | PNG de control: `identity-sheet.png`, piezas sueltas, pruebas a 16 y 32 px. |
| `concepts/` | Exploraciones viejas (dado con play, ampersand, placa). |

## Reglas

- **Color principal:** oro `#e5b567` sobre `#090b10` o `#11151f`. Contraste alto.
- **Una tinta:** el isótopo funciona en oro, negro o blanco. La forma no depende del color.
- **El &:** siempre en oro y a 1,14× del alto de las letras. No cambiarlo a blanco en la versión a color.
- **Espacio libre:** alrededor del logo, el alto de la calavera (unos 40 de 256 unidades).
- **Tamaño mínimo:** logo horizontal, 240 px de ancho. Isótopo, 24 px. A 16 px usar la calavera sola.
- **No hacer:** deformar, girar, agregar sombra o bisel, separar el isótopo del nombre, cambiar la tipografía.
- **Tipografía:** Cinzel 700 (SIL Open Font License). Todo el texto está trazado; no hace falta la fuente.
- **Escudo:** borde de oro de 16 unidades, parte superior en arco. El emblema va a 0,62 (clásico) y
  0,58 (dado), sin tocar el borde. No agregar línea interior: se cruza con las alas.

## Pruebas

- `identity-sheet.png`: isótopo, logotipo, ambos lockups, ícono, 32 px, 16 px y negro sobre claro.
- El isótopo se lee a 32 px. A 16 px queda justo; para ese tamaño va la calavera sola.
- Los escudos se compararon con la versión anterior en `renders/badges-compare.png`.
- Auditoría SVG: isótopo 99/100, logo horizontal 82/100 (el nombre es largo y suma muchos nudos de curva).
  Sin avisos en el emblema ni en el isótopo: los huesos del ala ya son contorno y la garra está a 60°.
  El logo horizontal solo conserva dos avisos del retrato chico: los ojos y la nariz de la calavera
  (5–6 unidades) desaparecen a tamaño reducido; para eso está la versión chica.
- Comparación del emblema: `renders/emblem-before-after.png`.
- No se hizo búsqueda de marca registrada.
