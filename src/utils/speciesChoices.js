import { FEATS, SKILLS } from '../data/dndData';
import { profBonus } from './character';

export const ORIGIN_FEATS = FEATS.filter((feat) => feat.category === 'origin');

const ALL_SKILL_KEYS = SKILLS.map((skill) => skill.key);
const SKILL_NAME_BY_KEY = new Map(SKILLS.map((skill) => [skill.key, skill.name]));

export const SPECIES_RULES = {
  Aasimar: {
    sizes: ['Mediano', 'Pequeño'],
    defaultSize: 'Mediano',
    extraTraits: [
      { name: 'Manos curativas', desc: 'Como acción de magia, tocas a una criatura y tiras tantos d4 como tu competencia; recupera ese total de PG. Una vez por descanso largo.' },
      { name: 'Portador de luz', desc: 'Conoces el truco Luz. Tu aptitud mágica para lanzarlo es Carisma.' },
      { name: 'Resistencia celestial', desc: 'Resistencia al daño necrótico y radiante.' },
      { name: 'Visión en la oscuridad', desc: 'Ves en oscuridad hasta 18 m.' },
      { name: 'Revelación celestial (nv. 3)', desc: 'Acción adicional: te transformas durante 1 minuto (una vez por descanso largo) y eliges forma. Una vez en cada turno tuyo sumas tu competencia como daño a un objetivo que dañes con un ataque o conjuro.' },
      { name: 'Alas celestiales (nv. 3)', desc: 'Forma de Revelación: vuelas a tu velocidad. El daño extra es radiante.' },
      { name: 'Fulgor interior (nv. 3)', desc: 'Forma de Revelación: luz brillante 3 m y tenue 3 m más. Al final de cada turno tuyo, las criaturas a 3 m reciben daño radiante igual a tu competencia. El daño extra es radiante.' },
      { name: 'Mortaja necrótica (nv. 3)', desc: 'Forma de Revelación: quienes no sean tus aliados a 3 m salvan Carisma (CD 8 + mod. Carisma + competencia) o quedan asustados hasta el final de tu siguiente turno. El daño extra es necrótico.' },
    ],
  },
  Dragonborn: {
    sizes: ['Mediano'],
    defaultSize: 'Mediano',
    choiceLabel: 'Herencia dracónica',
    choices: [
      { value: 'negro', label: 'Negro (Ácido)' },
      { value: 'azul', label: 'Azul (Relámpago)' },
      { value: 'laton', label: 'Latón (Fuego)' },
      { value: 'bronce', label: 'Bronce (Relámpago)' },
      { value: 'cobre', label: 'Cobre (Ácido)' },
      { value: 'oro', label: 'Oro (Fuego)' },
      { value: 'verde', label: 'Verde (Veneno)' },
      { value: 'rojo', label: 'Rojo (Fuego)' },
      { value: 'plata', label: 'Plata (Frío)' },
      { value: 'blanco', label: 'Blanco (Frío)' },
    ],
    extraTraits: [
      { name: 'Visión en la oscuridad', desc: 'Ves en penumbra como si fuera luz brillante hasta 18 m.' },
      { name: 'Arma de aliento', desc: 'Exhalas energía de tu herencia dracónica (1d10; escala en nv. 5, 11 y 17). Usos = competencia por descanso largo.' },
      { name: 'Resistencia dracónica', desc: 'Tienes resistencia al tipo de daño de tu herencia dracónica.' },
      { name: 'Vuelo dracónico (nv. 5)', desc: 'Una vez por descanso largo puedes manifestar alas espectrales durante 10 minutos.' },
    ],
  },
  Enano: {
    sizes: ['Mediano'],
    defaultSize: 'Mediano',
    extraTraits: [
      { name: 'Visión en la oscuridad', desc: 'Ves en oscuridad hasta 36 m.' },
      { name: 'Resiliencia enana', desc: 'Tienes resistencia al daño de veneno y ventaja en salvaciones para evitar o terminar el estado Envenenado.' },
      { name: 'Tenacidad enana', desc: 'Tus PG máximos aumentan en +1 por cada nivel.' },
      { name: 'Sentir la piedra', desc: 'Como acción adicional obtienes sentido sísmico de 18 m en piedra durante 10 minutos (usos = competencia por descanso largo).' },
    ],
  },
  Elfo: {
    sizes: ['Mediano'],
    defaultSize: 'Mediano',
    choiceLabel: 'Linaje élfico',
    choices: [
      { value: 'drow', label: 'Drow (visión 36 m · Luces danzantes)' },
      { value: 'alto', label: 'Alto elfo (Prestidigitación)' },
      { value: 'bosque', label: 'Elfo del bosque (velocidad 10,5 m · Arte druídico)' },
    ],
    skillLabel: 'Sentidos agudos (1 habilidad)',
    skillOptions: ['perspicacia', 'percepción', 'supervivencia'],
    extraTraits: [
      { name: 'Ascendencia feérica', desc: 'Ventaja en salvaciones para evitar o terminar el estado Hechizado.' },
      { name: 'Trance', desc: 'Terminas un descanso largo en 4 horas de meditación consciente.' },
    ],
  },
  Gnomo: {
    sizes: ['Pequeño'],
    defaultSize: 'Pequeño',
    choiceLabel: 'Linaje gnomo',
    choices: [
      { value: 'bosque', label: 'Gnomo del bosque (Ilusión menor y hablar con animales)' },
      { value: 'rocas', label: 'Gnomo de las rocas (Reparar, Prestidigitación y artilugios)' },
    ],
    extraTraits: [
      { name: 'Visión en la oscuridad', desc: 'Ves en oscuridad hasta 18 m.' },
      { name: 'Astucia gnoma', desc: 'Ventaja en salvaciones de Inteligencia, Sabiduría y Carisma.' },
    ],
  },
  Goliat: {
    sizes: ['Mediano'],
    defaultSize: 'Mediano',
    choiceLabel: 'Herencia gigante',
    choices: [
      { value: 'nubes', label: 'Nubes (Paso brumoso de gigante)' },
      { value: 'fuego', label: 'Fuego (Quemadura ígnea +1d10)' },
      { value: 'escarcha', label: 'Escarcha (Escalofrío gélido +1d6 y −3 m)' },
      { value: 'colina', label: 'Colina (Derribo de gigante)' },
      { value: 'piedra', label: 'Piedra (Aguante pétreo −1d12 daño)' },
      { value: 'tormenta', label: 'Tormenta (Trueno de tormenta 1d8)' },
    ],
    extraTraits: [
      { name: 'Constitución poderosa', desc: 'Ventaja para terminar el estado Agarrado y cuentas como un tamaño mayor para capacidad de carga.' },
      { name: 'Forma grande (nv. 5)', desc: 'Como acción adicional te vuelves Grande durante 10 minutos una vez por descanso largo.' },
    ],
  },
  Mediano: {
    sizes: ['Pequeño'],
    defaultSize: 'Pequeño',
    extraTraits: [
      { name: 'Valiente', desc: 'Ventaja en salvaciones para evitar o terminar el estado Asustado.' },
      { name: 'Agilidad mediana', desc: 'Puedes moverte a través del espacio de cualquier criatura de un tamaño mayor que tú.' },
      { name: 'Afortunado', desc: 'Al sacar un 1 natural en un d20 puedes volver a tirar el dado (debes usar el nuevo resultado).' },
      { name: 'Sigilo natural', desc: 'Puedes intentar Esconderte cuando estés cubierto por una criatura al menos un tamaño mayor que tú.' },
    ],
  },
  Humano: {
    sizes: ['Mediano', 'Pequeño'],
    defaultSize: 'Mediano',
    skillLabel: 'Habilidoso (1 habilidad extra)',
    skillOptions: ALL_SKILL_KEYS,
    originFeat: true,
    startsWithInspiration: true,
    extraTraits: [
      { name: 'Ingenioso', desc: 'Ganas Inspiración heroica cada vez que terminas un descanso largo.' },
    ],
  },
  Orco: {
    sizes: ['Mediano'],
    defaultSize: 'Mediano',
    extraTraits: [
      { name: 'Visión en la oscuridad', desc: 'Ves en oscuridad hasta 36 m.' },
      { name: 'Carrera de adrenalina', desc: 'Puedes Correr como acción adicional y ganar PG temporales iguales a tu competencia (usos = competencia por descanso corto o largo).' },
      { name: 'Resistencia implacable', desc: 'Una vez por descanso largo, si caes a 0 PG sin morir al instante, te quedas en 1 PG.' },
    ],
  },
  Tiefling: {
    sizes: ['Mediano', 'Pequeño'],
    defaultSize: 'Mediano',
    choiceLabel: 'Legado infernal',
    choices: [
      { value: 'abisal', label: 'Abisal (Veneno · Rociada venenosa)' },
      { value: 'ctonico', label: 'Ctónico (Necrótico · Toque helado)' },
      { value: 'infernal', label: 'Infernal (Fuego · Descarga de fuego)' },
    ],
    extraTraits: [
      { name: 'Visión en la oscuridad', desc: 'Ves en oscuridad hasta 18 m.' },
      { name: 'Presencia de otro mundo', desc: 'Conoces el truco Taumaturgia.' },
    ],
  },
};

export function getSpeciesRule(lineageName) {
  return SPECIES_RULES[lineageName] || { sizes: ['Mediano'], defaultSize: 'Mediano', extraTraits: [] };
}

export function defaultSpeciesSelection(lineageName) {
  const rule = getSpeciesRule(lineageName);
  return {
    size: rule.defaultSize || rule.sizes[0] || 'Mediano',
    choice: rule.choices?.[0]?.value || '',
    skill: '',
    originFeatId: '',
  };
}

export function sanitizeSpeciesSelection(selection, lineageName) {
  const rule = getSpeciesRule(lineageName);
  const safe = selection && typeof selection === 'object' ? selection : {};
  const size = rule.sizes.includes(safe.size) ? safe.size : (rule.defaultSize || rule.sizes[0] || 'Mediano');
  const choice = rule.choices?.some((item) => item.value === safe.choice) ? safe.choice : '';
  const skill = rule.skillOptions?.includes(safe.skill) ? safe.skill : '';
  const originFeatId = rule.originFeat && ORIGIN_FEATS.some((feat) => feat.id === safe.originFeatId)
    ? safe.originFeatId
    : '';
  return { size, choice, skill, originFeatId };
}

export function speciesSelectionIssues(lineageName, selection, takenSkills = []) {
  const rule = getSpeciesRule(lineageName);
  const safe = sanitizeSpeciesSelection(selection, lineageName);
  const issues = [];
  if (rule.choices?.length && !safe.choice) {
    issues.push({
      step: 1,
      text: `Elige ${rule.choiceLabel.toLowerCase()} para ${lineageName}.`,
      fix: `Ve al paso 1 (Especie) y selecciona una opción en «${rule.choiceLabel}».`,
    });
  }
  if (rule.skillOptions?.length && !safe.skill) {
    issues.push({
      step: 1,
      text: `Elige una habilidad en «${rule.skillLabel}» para ${lineageName}.`,
      fix: 'Ve al paso 1 (Especie) y elige una habilidad adicional.',
    });
  } else if (rule.skillOptions?.length && safe.skill && takenSkills.includes(safe.skill)) {
    const label = SKILL_NAME_BY_KEY.get(safe.skill) || safe.skill;
    issues.push({
      step: 1,
      text: `La habilidad de especie (${label}) ya está elegida en tu clase o trasfondo.`,
      fix: 'Elige una habilidad diferente en el paso 1 (Especie) para no desperdiciar la competencia.',
    });
  }
  if (rule.originFeat && !safe.originFeatId) {
    issues.push({
      step: 1,
      text: `Elige la dote de origen adicional de ${lineageName}.`,
      fix: 'Ve al paso 1 (Especie) y selecciona una dote de origen (Versátil).',
    });
  }
  return issues;
}

export function buildSpeciesOutcome(lineage, selection, level = 1) {
  const safeLevel = Math.max(1, Number(level) || 1);
  const pb = profBonus(safeLevel);
  const rule = getSpeciesRule(lineage?.name);
  const safe = sanitizeSpeciesSelection(selection, lineage?.name);
  const traits = [];
  const resources = [];
  let hpBonus = 0;
  let initBonus = 0;
  let speed = Number(lineage?.speed) || 9;

  if (lineage?.name === 'Elfo') {
    if (safe.choice === 'bosque') speed = 10.5;
    traits.push({
      name: 'Visión en la oscuridad',
      desc: safe.choice === 'drow'
        ? 'Ves en oscuridad hasta 36 m.'
        : 'Ves en oscuridad hasta 18 m.',
    });
  }

  traits.push({ name: `Tamaño: ${safe.size}`, desc: `Especie ${lineage?.name || 'Humano'} (reglas D&D 2024).` });

  if (rule.choices?.length && safe.choice) {
    const chosen = rule.choices.find((item) => item.value === safe.choice);
    if (chosen) {
      traits.push({ name: `${rule.choiceLabel}: ${chosen.label}`, desc: `Opción elegida para ${lineage?.name}.` });
    }
  }
  if (rule.skillOptions?.length && safe.skill) {
    const skillName = SKILL_NAME_BY_KEY.get(safe.skill) || safe.skill;
    traits.push({
      name: lineage?.name === 'Humano' ? `Habilidoso: ${skillName}` : `Sentidos agudos: ${skillName}`,
      desc: `Competencia adicional en ${skillName}.`,
    });
  }
  for (const trait of rule.extraTraits || []) {
    traits.push({ ...trait });
  }

  // Recursos de especie automáticos según D&D 2024
  if (lineage?.name === 'Aasimar') {
    resources.push({ name: 'Manos curativas', current: 1, max: 1, resetOn: 'long' });
    resources.push({ name: 'Revelación celestial (nv. 3)', current: 1, max: 1, resetOn: 'long' });
  } else if (lineage?.name === 'Dragonborn') {
    resources.push({ name: 'Arma de aliento', current: pb, max: pb, resetOn: 'long' });
  } else if (lineage?.name === 'Enano') {
    resources.push({ name: 'Sentir la piedra', current: pb, max: pb, resetOn: 'long' });
  } else if (lineage?.name === 'Goliat') {
    resources.push({ name: 'Herencia gigante', current: pb, max: pb, resetOn: 'long' });
  } else if (lineage?.name === 'Orco') {
    resources.push({ name: 'Carrera de adrenalina', current: pb, max: pb, resetOn: 'short' });
    resources.push({ name: 'Resistencia implacable', current: 1, max: 1, resetOn: 'long' });
  }

  // Dote de origen adicional (Humano · Versátil)
  let originFeat = null;
  if (rule.originFeat && safe.originFeatId) {
    originFeat = ORIGIN_FEATS.find((feat) => feat.id === safe.originFeatId) || null;
    if (originFeat) {
      const maxUses = originFeat.maxUsesByProf ? pb : originFeat.maxUses;
      traits.push({
        name: `Dote: ${originFeat.name}`,
        desc: originFeat.desc,
        ...(maxUses ? { maxUses, uses: maxUses, resetOn: originFeat.resetOn || 'long' } : {}),
      });
      if (originFeat.id === 'duro') hpBonus += safeLevel * 2;
      if (originFeat.id === 'alerta') initBonus += pb;
    }
  }

  return {
    size: safe.size,
    speed,
    traits,
    resources,
    hpBonus,
    initBonus,
    inspiration: Boolean(rule.startsWithInspiration),
    extraSkills: safe.skill ? [safe.skill] : [],
    originFeat,
  };
}
