// Entradas del equipo inicial que agrupan varios objetos. El peso es por unidad.
export const STARTING_ITEM_PARTS = {
  'Cota de Escamas + Escudo': [
    { name: 'Cota de Escamas', weight: 20.4, note: 'CA 14 + DES (máx. 2)' },
    { name: 'Escudo', weight: 2.7, note: '+2 a la CA' },
  ],
  'Cuero + Escudo de Madera': [
    { name: 'Armadura de Cuero', weight: 4.5, note: 'CA 11 + DES' },
    { name: 'Escudo de Madera', weight: 2.7, note: '+2 a la CA' },
  ],
  'Cota de Malla + Escudo': [
    { name: 'Cota de Malla', weight: 24.9, note: 'CA 16' },
    { name: 'Escudo', weight: 2.7, note: '+2 a la CA' },
  ],
  'Cota de Malla + Escudo de Templario': [
    { name: 'Cota de Malla', weight: 24.9, note: 'CA 16' },
    { name: 'Escudo de Templario', weight: 2.7, note: '+2 a la CA' },
  ],
  'Hacha Grande + Jabalinas (x4)': [
    { name: 'Hacha Grande', weight: 3.2, note: '1d12 cortante' },
    { name: 'Jabalina', weight: 0.9, note: '1d6 perforante, arrojadiza', quantity: 4 },
  ],
  'Estoque + Daga': [
    { name: 'Estoque', weight: 0.9, note: '1d8 perforante' },
    { name: 'Daga', weight: 0.5, note: '1d4 perforante' },
  ],
  'Dagas (x2) + Foco Arcano': [
    { name: 'Daga', weight: 0.5, note: '1d4 perforante', quantity: 2 },
    { name: 'Foco Arcano', weight: 0.5, note: 'Para lanzar conjuros' },
  ],
  'Maza + Símbolo Sagrado': [
    { name: 'Maza', weight: 1.8, note: '1d6 contundente' },
    { name: 'Símbolo Sagrado', weight: 0.5, note: 'Foco para conjuros' },
  ],
  'Bastón + Hoz': [
    { name: 'Bastón', weight: 1.8, note: '1d6 contundente' },
    { name: 'Hoz', weight: 0.9, note: '1d4 cortante' },
  ],
  'Arco Largo + Flechas (x20)': [
    { name: 'Arco Largo', weight: 0.9, note: '1d8 perforante' },
    { name: 'Flecha', weight: 0.05, note: 'Munición', quantity: 20 },
  ],
  'Espada Larga + Jabalinas (x5)': [
    { name: 'Espada Larga', weight: 1.4, note: '1d8 cortante' },
    { name: 'Jabalina', weight: 0.9, note: '1d6 perforante, arrojadiza', quantity: 5 },
  ],
  'Bastón + Daga': [
    { name: 'Bastón', weight: 1.8, note: '1d6 contundente' },
    { name: 'Daga', weight: 0.5, note: '1d4 perforante' },
  ],
  'Bastón + Dardos (x10)': [
    { name: 'Bastón', weight: 1.8, note: '1d6 contundente' },
    { name: 'Dardo', weight: 0.1, note: '1d4 perforante, arrojadizo', quantity: 10 },
  ],
  'Dagas (x2) + Ballesta Ligera': [
    { name: 'Daga', weight: 0.5, note: '1d4 perforante', quantity: 2 },
    { name: 'Ballesta Ligera', weight: 2.3, note: '1d8 perforante' },
  ],
  'Dagas (x2)': [
    { name: 'Daga', weight: 0.5, note: '1d4 perforante', quantity: 2 },
  ],
  'Herramientas de Ladrón + Disfraz': [
    { name: 'Herramientas de Ladrón', weight: 0.5, note: 'Ganzúas y espejo' },
    { name: 'Disfraz', weight: 1.4, note: 'Para hacerte pasar por otro' },
  ],
  'Grimorio + componentes': [
    { name: 'Grimorio', weight: 1.4, note: 'Tus conjuros escritos' },
    { name: 'Componentes', weight: 0.9, note: 'Materiales para conjuros' },
  ],
};

/** Convierte una entrada agrupada en objetos individuales; el resto queda igual. */
export function splitStartingItem(item) {
  const parts = Object.hasOwn(STARTING_ITEM_PARTS, item?.name) ? STARTING_ITEM_PARTS[item.name] : null;
  if (!parts) return [item];
  return parts.map(({ name, weight, quantity = 1 }, i) => ({
    // Rareza, notas y sintonización se quedan solo en el primer objeto.
    ...(i === 0 ? item : item.equipped ? { equipped: true } : {}),
    name,
    weight,
    quantity: quantity * (Number(item.quantity) || 1),
  }));
}
