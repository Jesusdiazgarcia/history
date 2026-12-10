const RULE_SYNONYMS = {
  accion: ['tu turno en combate'],
  adicional: ['tu turno en combate'],
  ca: ['clase de armadura'],
  cd: ['clase de dificultad'],
  concentracion: ['concentración'],
  dado: ['cómo funcionan los dados'],
  d20: ['cómo funcionan los dados'],
  espacio: ['ranuras de conjuro'],
  espacios: ['ranuras de conjuro'],
  reaccion: ['tu turno en combate', 'preparar'],
  tirar: ['cómo funcionan los dados'],
  tirada: ['cómo funcionan los dados'],
  prueba: ['cómo funcionan los dados'],
  habilidad: ['cómo funcionan los dados'],
  golpe: ['atacar'],
  impactar: ['atacar'],
  movimiento: ['correr', 'destrabarse'],
  ventaja: ['cómo funcionan los dados'],
  correr: ['correr (dash)'],
  defensa: ['cobertura media'],
  armadura: ['cobertura media'],
  morir: ['al llegar a 0 pg'],
  caido: ['al llegar a 0 pg'],
  hechizo: ['concentración'],
  conjuro: ['concentración'],
  descansar: ['descanso corto vs. largo'],
  recuperar: ['descanso corto vs. largo'],
};

const normalize = (value) => value
  .toLocaleLowerCase('es')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '');

export const matchesRuleSearch = (query, ...values) => {
  const normalizedQuery = normalize(query.trim());
  if (!normalizedQuery) return true;
  const haystack = normalize(values.join(' '));
  const aliases = (RULE_SYNONYMS[normalizedQuery] || []).map(normalize);
  const terms = normalizedQuery.split(/\s+/).filter((term) => term.length > 2);
  return [normalizedQuery, ...aliases, ...terms].some((term) => haystack.includes(term));
};
