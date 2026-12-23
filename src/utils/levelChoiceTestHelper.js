import { previewLevel } from './levelUp';

// Solo para pruebas: completa las decisiones obligatorias con opciones válidas.
export function withLevelChoices(char, form, milestones = false) {
  let next = { ...form };
  for (let pass = 0; pass < 4; pass++) {
    const preview = previewLevel(char, next, milestones);
    const decisions = preview.decisions;
    if (!decisions?.hasChoices) return next;
    const currentGroups = decisions.groups.filter((group) => group.needed > 0);
    for (const group of currentGroups) {
      const current = Array.isArray(next[group.field]) ? next[group.field] : [];
      if (current.length >= group.needed) continue;
      const available = group.options.filter((option) =>
        !option.disabled && !current.includes(option.value));
      const additions = available.slice(0, group.needed - current.length).map((option) => option.value);
      if (additions.length) next = { ...next, [group.field]: [...current, ...additions] };
    }
    for (const feature of decisions.features) {
      if (feature.selected) continue;
      const first = feature.options[0];
      if (first) next = {
        ...next,
        classFeatureChoices: { ...(next.classFeatureChoices || {}), [feature.key]: first.value },
      };
    }
    for (const field of ['cantrips', 'spells']) {
      const spells = decisions.spells?.[field];
      if (!spells?.needed) continue;
      const current = Array.isArray(next[field]) ? next[field] : [];
      if (current.length >= spells.needed) continue;
      const available = spells.options.filter((option) => !current.includes(option.value));
      const additions = available.slice(0, spells.needed - current.length).map((option) => option.value);
      if (additions.length) next = { ...next, [field]: [...current, ...additions] };
    }
  }
  return next;
}
