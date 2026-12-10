const ACTION_SKILL_MATCHES = [
  {
    key: 'investigacion',
    reason: 'Buscar pistas, examinar un objeto o deducir cómo funciona.',
    terms: ['buscar', 'investigar', 'examinar', 'inspeccionar', 'deducir', 'pista', 'cerradura'],
  },
  {
    key: 'percepcion',
    reason: 'Detectar algo con los sentidos o vigilar el entorno.',
    terms: ['ver', 'escuchar', 'detectar', 'notar', 'observar', 'vigilar', 'ruido', 'rastro'],
  },
  {
    key: 'persuasión',
    reason: 'Convencer, negociar o pedir ayuda con tacto.',
    terms: ['convencer', 'negociar', 'persuadir', 'pedir ayuda', 'calmar'],
  },
  {
    key: 'engaño',
    reason: 'Mentir, fingir o esconder tus intenciones.',
    terms: ['mentir', 'fingir', 'engañar', 'disfrazar', 'ocultar la verdad'],
  },
  {
    key: 'sigilo',
    reason: 'Moverte sin que te vean ni te oigan.',
    terms: ['sigilo', 'esconderme', 'colarme', 'escabullir', 'sin que me vean'],
  },
  {
    key: 'atletismo',
    reason: 'Trepar, nadar, saltar lejos o forzar algo.',
    terms: ['trepar', 'nadar', 'empujar', 'levantar', 'forzar', 'saltar lejos'],
  },
  {
    key: 'acrobacias',
    reason: 'Mantener el equilibrio o hacer una maniobra ágil.',
    terms: ['equilibrio', 'voltereta', 'maniobra', 'saltar entre', 'balancearme'],
  },
  {
    key: 'conArcano',
    reason: 'Recordar algo sobre magia, conjuros o criaturas mágicas.',
    terms: ['magia', 'conjuro', 'runa', 'arcano', 'criatura mágica'],
  },
  {
    key: 'naturaleza',
    reason: 'Reconocer plantas, animales o señales del clima.',
    terms: ['planta', 'animal', 'clima', 'huella', 'veneno natural'],
  },
  {
    key: 'tratoAnimales',
    reason: 'Calmar, guiar o entender el comportamiento de un animal.',
    terms: ['calmar al animal', 'guiar al caballo', 'domar', 'animal asustado'],
  },
];

const normalizeText = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .trim();

export function suggestActionChecks(description) {
  const text = normalizeText(description);
  if (!text) return [];
  return ACTION_SKILL_MATCHES
    .filter((match) => match.terms.some((term) => text.includes(normalizeText(term))))
    .slice(0, 3)
    .map(({ key, reason }) => ({ key, reason }));
}
