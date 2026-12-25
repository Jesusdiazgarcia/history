export const TOOL_PROFICIENCIES = [
  'Herramientas de alquimista', 'Herramientas de cervecero', 'Herramientas de calígrafo',
  'Herramientas de carpintero', 'Herramientas de cartógrafo', 'Herramientas de zapatero',
  'Utensilios de cocinero', 'Herramientas de cristalero', 'Herramientas de joyero',
  'Herramientas de peletero', 'Herramientas de albañil', 'Suministros de pintor',
  'Herramientas de alfarero', 'Herramientas de herrero', 'Herramientas de hojalatero',
  'Herramientas de tejedor', 'Herramientas de tallista', 'Herramientas de ladrón',
  'Herramientas de navegador', 'Kit de disfraz', 'Kit de falsificación', 'Kit de herborista',
  'Kit de venenos', 'Kit de juegos', 'Instrumento musical',
];

export const WEAPON_MASTERY_OPTIONS = [
  'Hacha de batalla', 'Daga', 'Gran hacha', 'Espada larga', 'Martillo de guerra',
  'Maza', 'Pica', 'Tridente', 'Estoque', 'Cimitarra', 'Espada corta',
  'Espada a dos manos', 'Martillo pesado', 'Lanza', 'Arco corto', 'Arco largo',
  'Ballesta ligera', 'Ballesta pesada', 'Ballesta de mano', 'Jabalina', 'Hoz',
];

export const FEAT_CHOICE_RULES = {
  diestro: { skills: 3, tools: 3, total: 3 },
  'habilidoso-general': { skills: 3, tools: 3, total: 3 },
  'experto-habilidades': { skillProficiency: 1, expertise: 1 },
  resiliente: { savingThrow: true },
  observador: { skillChoices: ['percepcion', 'investigación', 'perspicacia'] },
  'adepto-elemental': { element: true },
  'tocado-hadas': { spell: 'fey', spellAbility: true },
  'tocado-sombras': { spell: 'shadow', spellAbility: true },
  'lanzador-rituales': { ritualSpells: 2, spellAbility: true },
  'maestro-armas': { weapons: 3 },
};

export const ELEMENTAL_DAMAGE_TYPES = ['Ácido', 'Frío', 'Fuego', 'Rayo', 'Trueno'];
