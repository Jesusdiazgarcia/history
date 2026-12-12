# Death & Plays — identidad

## Idea

**Dado y play.** Un dado de veinte caras con un play recortado en el centro. El hexágono es el dado;
el triángulo es jugar. Una sola forma, sin texto, que se lee a 16 px y sirve como ícono de app.
El play queda centrado en el dado: el margen es igual a los dos lados. En el logotipo, el **&** va en oro
y un poco más grande: es la bisagra del nombre y el detalle que la marca recuerda.

## Archivos

| Archivo | Uso |
|---|---|
| `death-and-plays-symbol-gold.svg` | Símbolo principal sobre fondos oscuros (`#090b10`, `#11151f`). |
| `death-and-plays-symbol-black.svg` | Una tinta para fondos claros. |
| `death-and-plays-symbol-white.svg` | Una tinta para fotos y fondos con textura. |
| `death-and-plays-icon.svg` | Ícono de app y favicon: oro sobre placa `#11151f`, radio 22 %. |
| `death-and-plays-lockup.svg` | Lockup horizontal. Texto en contornos, sin fuentes. |
| `death-and-plays-lockup-stacked.svg` | Lockup vertical para espacios angostos. |
| `concepts/` | Los tres conceptos: Dado y play, Ampersand y Placa. |
| `renders/` | PNG de control, incluida la prueba a 16 px. |

## Reglas

- **Color principal:** oro `#e5b567`. Sobre el fondo oscuro de la app el contraste es alto.
- **Una tinta:** el símbolo funciona en oro, negro o blanco. La forma no depende del color.
- **Espacio libre:** alrededor del símbolo, un cuarto de su alto (56 de 256 unidades). Nada entra en ese margen.
- **Tamaño mínimo:** 16 px en pantalla, 8 mm en impresión.
- **No hacer:** deformar, girar, agregar sombra o bisel, usar el lockup sobre una foto sin la versión blanca, cambiar la tipografía.
- **Tipografía:** Cinzel 700 (SIL Open Font License). El lockup ya está trazado a curvas; no necesita la fuente instalada.

## Pruebas

- `svg_audit.py`: símbolo e ícono, 100/100. Lockup: avisa por complejidad (normal en texto) y por un ángulo de 122,2° que viene de la tipografía.
- Prueba de tamaño: el símbolo se leyó a 16 px.
- No se hizo búsqueda de marca registrada.
