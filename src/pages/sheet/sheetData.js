import { SKILLS } from '../../data/dndData';

export const profClass = (prof) =>
  prof === 2 ? 'prof-expertise' : prof === 1 ? 'prof-proficient' : 'prof-none';

export const COINS = [
  { key: 'pc', label: 'PC', dot: 'bg-semantic-warning/60 border-semantic-warning' },
  { key: 'pp', label: 'PP', dot: 'bg-text-secondary/50 border-text-primary' },
  { key: 'pe', label: 'PE', dot: 'bg-semantic-hp/50 border-semantic-hp' },
  { key: 'po', label: 'PO', dot: 'bg-accent-gold border-text-primary', ornate: true },
  { key: 'ppt', label: 'PPT', dot: 'bg-text-primary/80 border-accent-gold' },
];

export const CHARACTER_CONDITIONS = [
  'Cegado', 'Encantado', 'Ensordecido', 'Asustado', 'Agarrado', 'Congelado',
  'Incapacitado', 'Invisible', 'Paralizado', 'Petrificado', 'Envenenado',
  'Derribado', 'Restringido', 'Aturdido', 'Inconsciente', 'Concentración',
];

export const SKILL_HINTS = {
  acrobacias: 'Equilibrio, volteretas o escapar de un agarre.',
  atletismo: 'Trepar, saltar, nadar, empujar o agarrar.',
  conArcano: 'Recordar conocimientos sobre magia, conjuros o criaturas mágicas.',
  engaño: 'Mentir o esconder tus intenciones.',
  historia: 'Recordar sucesos, culturas y leyendas del pasado.',
  interpretación: 'Entretener a otros con música, actuación o narración.',
  intimidación: 'Presionar a alguien con amenazas o una actitud imponente.',
  investigación: 'Buscar pistas y deducir cómo funciona algo.',
  juegoManos: 'Esconder objetos, abrir cerraduras o hacer trucos manuales.',
  medicina: 'Estabilizar a alguien herido o reconocer una enfermedad.',
  naturaleza: 'Recordar conocimientos sobre animales, plantas y el clima.',
  sigilo: 'Moverte sin ser visto ni oído.',
  percepcion: 'Notar peligros, ruidos o detalles con tus sentidos.',
  perspicacia: 'Detectar si alguien miente o cuáles son sus intenciones.',
  persuasión: 'Convencer con diplomacia o encanto.',
  religión: 'Recordar conocimientos sobre dioses, ritos y símbolos sagrados.',
  supervivencia: 'Seguir rastros, orientarte y sobrevivir en la naturaleza.',
  tratoAnimales: 'Calmar, entrenar o interpretar el comportamiento de animales.',
};

export const QUICK_SKILL_KEYS = ['percepcion', 'sigilo', 'perspicacia', 'atletismo'];
export const MAX_QUICK_SKILLS = 6;

export function readQuickSkills(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    if (!Array.isArray(saved)) return QUICK_SKILL_KEYS;
    const valid = [...new Set(saved.filter((skillKey) => SKILLS.some((skill) => skill.key === skillKey)))];
    return valid.length ? valid.slice(0, MAX_QUICK_SKILLS) : QUICK_SKILL_KEYS;
  } catch (error) {
    console.error('No se pudieron cargar los atajos de tiradas.', error);
    return QUICK_SKILL_KEYS;
  }
}
