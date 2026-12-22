import { SKILLS } from '../data/skills.js';
import { SUBCLASSES } from '../data/dndData';

const SKILL_LABELS = new Map(SKILLS.map((skill) => [skill.key, skill.name]));
const formatSkillName = (key) => SKILL_LABELS.get(key) || key;

export function computeOriginBonuses(originSelection, background) {
  const allowed = Array.isArray(background?.abilityOptions) ? background.abilityOptions : [];
  const mode = originSelection?.mode === 'threeOne' ? 'threeOne' : 'twoOne';
  const expectedCount = mode === 'threeOne' ? 3 : 2;
  const rawKeys = Array.isArray(originSelection?.keys) ? originSelection.keys : [];
  const uniqueValid = [];
  for (const key of rawKeys) {
    if (!key || uniqueValid.includes(key)) continue;
    if (allowed.length && !allowed.includes(key)) continue;
    uniqueValid.push(key);
    if (uniqueValid.length >= expectedCount) break;
  }
  return uniqueValid.reduce((acc, key, index) => ({
    ...acc,
    [key]: mode === 'threeOne' ? 1 : index === 0 ? 2 : 1,
  }), {});
}

export function resolveCompatibleBackgroundSelection(currentSelection, nextBackground) {
  const options = Array.isArray(nextBackground?.abilityOptions) ? nextBackground.abilityOptions : [];
  const mode = currentSelection?.mode === 'threeOne' && options.length >= 3 ? 'threeOne' : 'twoOne';
  const targetCount = mode === 'threeOne' ? 3 : 2;
  const currentKeys = Array.isArray(currentSelection?.keys) ? currentSelection.keys : [];
  const retained = [];
  for (const key of currentKeys) {
    if (options.includes(key) && !retained.includes(key)) retained.push(key);
    if (retained.length >= targetCount) break;
  }
  for (const option of options) {
    if (retained.length >= targetCount) break;
    if (!retained.includes(option)) retained.push(option);
  }
  return { mode, keys: retained };
}

export function auditBuilderState({
  name = '',
  background,
  originSelection,
  cls,
  subclass,
  level = 1,
  pickedSkills = [],
  remaining = 0,
  skillLimit = 2,
}) {
  const issues = [];
  const warnings = [];
  const allowedOrigins = Array.isArray(background?.abilityOptions) ? background.abilityOptions : [];
  const expectedOriginCount = originSelection?.mode === 'threeOne' ? 3 : 2;
  const rawOriginKeys = Array.isArray(originSelection?.keys)
    ? originSelection.keys.slice(0, expectedOriginCount)
    : [];

  if (new Set(rawOriginKeys).size !== rawOriginKeys.length) {
    issues.push({
      step: 2,
      text: 'Hay un atributo repetido en las mejoras del trasfondo.',
      fix: 'Ve al paso 2 (Trasfondo) y elige atributos distintos para cada bonificación.',
    });
  }
  if (allowedOrigins.length && rawOriginKeys.some((key) => !allowedOrigins.includes(key))) {
    issues.push({
      step: 2,
      text: 'Alguna mejora de atributo no pertenece al trasfondo seleccionado.',
      fix: 'Ve al paso 2 (Trasfondo) y vuelve a seleccionar los atributos permitidos.',
    });
  }
  if (!Number.isInteger(level) || level < 1 || level > 20) {
    issues.push({
      step: 3,
      text: 'El nivel inicial debe ser un número entero entre 1 y 20.',
      fix: 'Ajusta el nivel inicial en el paso 3 (Clase).',
    });
  }
  if (level >= 3 && SUBCLASSES[cls?.name] && !SUBCLASSES[cls.name].includes(subclass)) {
    issues.push({
      step: 3,
      text: 'Falta elegir la subclase de ' + cls.name + '.',
      fix: 'Elige una especialización en el paso 3 (Clase).',
    });
  }
  if (new Set(pickedSkills).size !== pickedSkills.length ||
      (cls?.skills && pickedSkills.some(key => !cls.skills.includes(key)))) {
    issues.push({
      step: 3,
      text: 'Hay habilidades repetidas o de otra clase en el borrador.',
      fix: 'Vuelve a seleccionar tu clase y revisa las habilidades del paso 3.',
    });
  }
  if (pickedSkills.length !== skillLimit) {
    issues.push({
      step: 3,
      text: `Has elegido ${pickedSkills.length} de ${skillLimit} habilidades de ${cls?.name || 'tu clase'}.`,
      fix: `Ve al paso 3 (Clase) y selecciona exactamente ${skillLimit} habilidades.`,
    });
  }
  if (remaining < 0) {
    issues.push({
      step: 4,
      text: `Excediste el presupuesto de 27 puntos (${remaining}).`,
      fix: 'Reduce algún atributo en el paso 4 (Atributos) hasta que queden 0 o más puntos.',
    });
  } else if (remaining > 0) {
    warnings.push({
      step: 4,
      text: `Todavía te quedan ${remaining} punto${remaining === 1 ? '' : 's'} de atributo sin repartir.`,
      fix: 'Opcional: vuelve al paso 4 para aprovechar todos los puntos.',
    });
  }

  const bgSkills = Array.isArray(background?.skills) ? background.skills : [];
  const overlappingSkills = pickedSkills.filter((skill) => bgSkills.includes(skill));
  if (overlappingSkills.length > 0) {
    const labels = overlappingSkills.map(formatSkillName);
    warnings.push({
      step: 3,
      text: `Hay ${overlappingSkills.length} habilidad${overlappingSkills.length === 1 ? '' : 'es'} repetida${overlappingSkills.length === 1 ? '' : 's'} entre clase y trasfondo (${labels.join(', ')}).`,
      fix: 'No se duplica la bonificación; puedes elegir otra habilidad de clase en el paso 3.',
    });
  }

  const cleanName = String(name || '').trim();
  if (!cleanName || cleanName === 'Nuevo Héroe') {
    warnings.push({
      step: 5,
      text: cleanName ? 'Usas el nombre genérico «Nuevo Héroe».' : 'El personaje no tiene nombre.',
      fix: 'Puedes escribir un nombre propio aquí antes de guardar.',
    });
  }

  return {
    issues,
    warnings,
    overlappingSkills,
    canSave: issues.length === 0,
  };
}
