# Death & Plays — identidad

## Idea

**Espada, calavera y alas.** Una espada vertical con una calavera de pomo y un par de alas de dragón
como guarda. La espada manda: se lee primero la silueta. La calavera pone el tono y las alas traen al dragón.
Las alas tienen brazo, garra en la muñeca y dos huesos marcados en oro oscuro (`#a9742c`); la membrana
es el área dorada. En las versiones de una tinta los huesos se funden con la membrana: el ala queda en silueta.

## Archivos

| Archivo | Uso |
|---|---|
| `death-and-plays-symbol-gold.svg` | Símbolo principal sobre fondos oscuros (`#090b10`, `#11151f`). |
| `death-and-plays-symbol-black.svg` | Una tinta para fondos claros. |
| `death-and-plays-symbol-white.svg` | Una tinta para fotos y fondos con textura. |
| `death-and-plays-symbol-small.svg` | Solo la calavera, para favicon y avatares chicos. |
| `death-and-plays-icon.svg` | Ícono de app: oro sobre placa `#11151f`, radio 22 %. |
| `death-and-plays-lockup.svg` | Lockup horizontal. Texto en contornos, sin fuentes. El **&** va en oro y un poco más grande. |
| `death-and-plays-lockup-stacked.svg` | Lockup vertical para espacios angostos. |
| `renders/` | PNG de control: símbolo, ícono, lockups, pruebas a 16 y 32 px. |
| `concepts/` | Exploraciones anteriores (dado con play, ampersand, placa). |

## Reglas

- **Color principal:** oro `#e5b567`. Sobre el fondo oscuro de la app el contraste es alto.
- **Una tinta:** el emblema funciona en oro, negro o blanco. La forma no depende del color.
- **Espacio libre:** alrededor del símbolo, un cuarto de su alto (64 de 256 unidades).
- **Tamaño mínimo:** el emblema completo, 32 px. Por debajo, usar la calavera sola (`-small`). En impresión, 12 mm.
- **No hacer:** deformar, girar, agregar sombra o bisel, cambiar la tipografía, separar las alas de la espada.
- **Tipografía:** Cinzel 700 (SIL Open Font License). El lockup ya está trazado a curvas; no necesita la fuente instalada.

## Pruebas

- `svg_audit.py`: símbolo e ícono, 91/100. Los avisos son ángulos de las alas a 43,2° y 136,8°: están dibujados a mano y conviene ajustarlos a 45° en el archivo final.
- Tamaño: el emblema completo se lee a 32 px. A 16 px se usa la calavera sola; se vio bien.
- No se hizo búsqueda de marca registrada.
