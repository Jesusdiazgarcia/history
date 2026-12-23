// Equipo base D&D 2024. Pesos en kg (libras × 0,4536, a un decimal).
// Los nombres de armaduras y escudos deben coincidir con las reglas de utils/character.js.
const make = (category, slot, extra = {}) => ([name, weight, notes, more = {}]) => ({
  name, weight, category, slot, rarity: 'comun', consumable: false, notes, ...extra, ...more,
});

export const EQUIPMENT_CATALOG = [
  ...[
    ['Daga', 0.5, '1d4 perforante. Sutil, ligera, arrojadiza.'],
    ['Espada corta', 0.9, '1d6 perforante. Sutil, ligera.'],
    ['Espada larga', 1.4, '1d8 cortante. Versátil (1d10).'],
    ['Gran hacha', 3.2, '1d12 cortante. Pesada, a dos manos.'],
    ['Maza', 1.8, '1d6 contundente.'],
    ['Bastón', 1.8, '1d6 contundente. Versátil (1d8).'],
    ['Lanza', 1.4, '1d6 perforante. Arrojadiza, versátil (1d8).'],
    ['Arco largo', 0.9, '1d8 perforante. Munición, pesada, a dos manos.'],
    ['Ballesta ligera', 2.3, '1d8 perforante. Munición, recarga, a dos manos.'],
  ].map(make('weapon', 'main')),
  ...[
    ['Armadura acolchada', 3.6, 'Ligera. CA 11 + Des. Desventaja en Sigilo.'],
    ['Armadura de cuero', 4.5, 'Ligera. CA 11 + Des.'],
    ['Armadura de cuero tachonado', 5.9, 'Ligera. CA 12 + Des.'],
    ['Camisa de malla', 9.1, 'Media. CA 13 + Des (máx. 2).'],
    ['Cota de escamas', 20.4, 'Media. CA 14 + Des (máx. 2). Desventaja en Sigilo.'],
    ['Cota de malla', 24.9, 'Pesada. CA 16. Fue 13. Desventaja en Sigilo.'],
    ['Armadura de placas', 29.5, 'Pesada. CA 18. Fue 15. Desventaja en Sigilo.'],
  ].map(make('armor', 'body')),
  ...[['Escudo', 2.7, '+2 a la CA.']].map(make('shield', 'off')),
  ...[
    ['Poción de curación', 0.2, 'Recuperas 2d4 + 2 PG. Acción adicional.'],
    ['Antídoto', 0, 'Ventaja contra el estado envenenado durante 1 hora.'],
    ['Raciones (1 día)', 0.9, 'Comida para un día.'],
    ['Antorcha', 0.5, 'Luz brillante 6 m y tenue otros 6 m durante 1 hora.'],
    ['Frasco de aceite', 0.5, 'Combustible para lámparas; también puede arrojarse.'],
  ].map(make('consumable', 'consumable', { consumable: true })),
  ...[
    ['Cuerda de cáñamo', 2.3, '15 m de cuerda.'],
    ['Kit de sanador', 1.4, 'Estabiliza a una criatura con 0 PG. 10 usos.', { maxUses: 10 }],
    ['Herramientas de ladrón', 0.5, 'Abrir cerraduras y desarmar trampas.'],
    ['Mochila', 2.3, 'Contenedor para tu equipo.'],
    ['Saco de dormir', 3.2, 'Para descansar al raso.'],
    ['Palanca', 2.3, 'Ventaja en pruebas de Fuerza donde sirva hacer palanca.'],
    ['Yesquero', 0.5, 'Para encender fuego.'],
  ].map(make('gear', 'misc')),
];
