import { normalizeText } from '../utils/inventoryFilter.js';
import { inferItemCategory, getCategoryMeta } from '../utils/inventoryVisual.js';

// [descripción, qué aporta]
const ITEM_INFO = {
  'daga': ['Hoja corta y fácil de ocultar.', '1d4 perforante. Sutil, ligera, arrojadiza.'],
  'espada corta': ['Hoja ágil para combate cercano.', '1d6 perforante. Sutil, ligera.'],
  'espada larga': ['Hoja recta de guerrero.', '1d8 cortante; 1d10 a dos manos.'],
  'gran hacha': ['Hacha pesada de doble filo.', '1d12 cortante. A dos manos.'],
  'hacha grande': ['Hacha pesada de doble filo.', '1d12 cortante. A dos manos.'],
  'estoque': ['Hoja fina hecha para estocadas.', '1d8 perforante. Sutil.'],
  'maza': ['Cabeza de metal sobre un mango.', '1d6 contundente.'],
  'baston': ['Vara de madera resistente.', '1d6 contundente; 1d8 a dos manos.'],
  'hoz': ['Hoja curva de labranza.', '1d4 cortante. Ligera.'],
  'lanza': ['Asta con punta afilada.', '1d6 perforante. Arrojadiza.'],
  'jabalina': ['Lanza ligera para arrojar.', '1d6 perforante a distancia o cuerpo a cuerpo.'],
  'dardo': ['Proyectil pequeño de mano.', '1d4 perforante. Arrojadizo, sutil.'],
  'arco largo': ['Arco de gran alcance.', '1d8 perforante a distancia.'],
  'ballesta ligera': ['Ballesta manejable.', '1d8 perforante a distancia. Requiere recarga.'],
  'flecha': ['Munición para arco.', 'Permite disparar el arco.'],
  'armadura acolchada': ['Capas de tela acolchada.', 'CA 11 + Des. Desventaja en Sigilo.'],
  'armadura de cuero': ['Cuero endurecido y flexible.', 'CA 11 + Des.'],
  'armadura de cuero tachonado': ['Cuero reforzado con remaches.', 'CA 12 + Des.'],
  'camisa de malla': ['Anillas que se llevan bajo la ropa.', 'CA 13 + Des (máx. 2).'],
  'cota de escamas': ['Placas solapadas sobre cuero.', 'CA 14 + Des (máx. 2). Desventaja en Sigilo.'],
  'cota de malla': ['Anillas de metal entrelazadas.', 'CA 16. Desventaja en Sigilo.'],
  'armadura de placas': ['Protección completa de acero.', 'CA 18. Desventaja en Sigilo.'],
  'escudo': ['Se sujeta con un brazo.', '+2 a la CA.'],
  'escudo de madera': ['Se sujeta con un brazo.', '+2 a la CA.'],
  'escudo de templario': ['Se sujeta con un brazo.', '+2 a la CA.'],
  'pocion de curacion': ['Frasco con un líquido rojo.', 'Recupera 2d4 + 2 PG.'],
  'antidoto': ['Remedio contra venenos.', 'Ventaja contra el estado envenenado durante 1 hora.'],
  'raciones': ['Comida seca para viajar.', 'Alimento para un día.'],
  'antorcha': ['Palo con la punta inflamable.', 'Luz durante 1 hora.'],
  'frasco de aceite': ['Aceite inflamable.', 'Alimenta lámparas; puede arrojarse.'],
  'cuerda de canamo': ['15 metros de cuerda.', 'Sirve para trepar, atar o arrastrar.'],
  'kit de sanador': ['Vendas y ungüentos.', 'Estabiliza a una criatura con 0 PG. 10 usos.'],
  'herramientas de ladron': ['Ganzúas y utensilios finos.', 'Permite abrir cerraduras y desarmar trampas.'],
  'mochila': ['Bolsa que se lleva a la espalda.', 'Guarda tu equipo.'],
  'saco de dormir': ['Manta enrollable.', 'Descanso más cómodo al raso.'],
  'palanca': ['Barra de hierro.', 'Ventaja al hacer palanca.'],
  'yesquero': ['Pedernal, eslabón y yesca.', 'Enciende fuego.'],
  'foco arcano': ['Objeto que canaliza magia.', 'Sustituye componentes sin coste.'],
  'simbolo sagrado': ['Emblema de tu deidad.', 'Foco para conjuros divinos.'],
  'componentes': ['Materiales y foco para magia.', 'Permite lanzar conjuros con componentes.'],
  'componentes y foco arcano': ['Materiales y foco para magia.', 'Permite lanzar conjuros con componentes.'],
  'grimorio': ['Libro de conjuros.', 'Guarda tus conjuros preparables.'],
  'disfraz': ['Ropa y accesorios.', 'Ayuda a hacerte pasar por otra persona.'],
  'kit de artista': ['Útiles para actuar.', 'Equipo para espectáculos.'],
  'paquete de explorador': ['Conjunto de utensilios de aventura.', 'Reúne equipo básico en un solo bulto.'],
  'paquete de sacerdote': ['Conjunto de utensilios de aventura.', 'Reúne equipo básico en un solo bulto.'],
  'paquete de erudito': ['Conjunto de utensilios de aventura.', 'Reúne equipo básico en un solo bulto.'],
  'paquete de dungeonero': ['Conjunto de utensilios de aventura.', 'Reúne equipo básico en un solo bulto.'],
  'paquete de granuja': ['Conjunto de utensilios de aventura.', 'Reúne equipo básico en un solo bulto.'],
  'ropa arcana': ['Ropa cómoda, sin armadura.', 'No aporta CA por sí sola.'],
  'ropa de erudito': ['Ropa cómoda, sin armadura.', 'No aporta CA por sí sola.'],
  'vestiduras de monje': ['Ropa cómoda, sin armadura.', 'No aporta CA por sí sola.'],
  'ropa de explorador (sin armadura)': ['Ropa cómoda, sin armadura.', 'No aporta CA por sí sola.'],
};

const FALLBACK = {
  weapon: ['Un arma.', 'Permite atacar; revisa su daño con el DM.'],
  armor: ['Una protección para el cuerpo.', 'Mejora la defensa; revisa su CA con el DM.'],
  shield: ['Un escudo.', '+2 a la CA.'],
  consumable: ['Se gasta al usarlo.', 'Efecto por definir con el DM.'],
};

/** Descripción y aporte de un objeto. Lo que escriba el usuario en `effect` tiene prioridad. */
export function describeItem(item) {
  const name = normalizeText(item?.name)
    .replace(/\s*\+[1-3]\b/, '')
    .replace(/\s*\((x\d+|1 dia|equipada|\+2 ca)\)/, '');
  const category = inferItemCategory(item);
  const [description, base] = (Object.hasOwn(ITEM_INFO, name) && ITEM_INFO[name]) || FALLBACK[category]
    || [`${getCategoryMeta(category).label}.`, 'Sin bonificación definida.'];
  const bonus = String(item?.name || '').match(/\+([1-3])\b(?!\s*CA)/)?.[1];
  const magic = !bonus ? '' : ['armor', 'shield'].includes(category) ? ` +${bonus} mágico a la CA.`
    : category === 'weapon' ? ` +${bonus} mágico al ataque y al daño.` : '';
  return { description, effect: item?.effect?.trim() || base + magic };
}
