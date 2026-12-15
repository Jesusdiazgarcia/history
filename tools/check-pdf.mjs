import { formatCampaignSections } from '../src/utils/pdfText.js';

const sample = `LA CAÍDA DE BALDUR
Una aventura para cuatro personajes de nivel 3.

CAPÍTULO 1. LA PUERTA NORTE
Los personajes llegan al pueblo al atardecer. La puerta está cerrada y un guardia los observa desde la muralla.

12

Escena 2: El mercado vacío
Las calles están vacías. Un perro ladra en la distancia y una mujer cierra la ventana al verlos pasar.

PNJ: Marta la panadera
Marta sabe quién cerró la puerta. Pide una moneda de plata y no habla delante de extraños.

Recompensas
Una daga de plata, 25 monedas de oro y un mapa de las catacumbas.

El texto sigue con una palabra cor-
tada al final de la línea.`;

const result = formatCampaignSections(sample);
console.log('título:', result.title);
console.log('secciones:', result.sections.length);
result.sections.forEach((section) => {
  console.log(`- [${section.type}] ${section.heading} (${section.paragraphs.length} párrafos)`);
});
console.log('cuenta:', JSON.stringify(result.counts));
console.log('último párrafo:', result.sections.at(-1)?.paragraphs.at(-1));
