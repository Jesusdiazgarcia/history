import { CLASS_RESOURCE_PRESETS } from '../data/dndData';
import { mod } from './character';
import { classInfo } from './progression';

function availablePresets(classes, stats) {
  return classes.flatMap(({ name, level, subclass }) => CLASS_RESOURCE_PRESETS
    .filter(p => p.owner === name && level >= p.min && (!p.subclass || p.subclass === subclass))
    .map(p => ({
      name: p.name, owner: name, legacy: p.legacy,
      max: p.ability ? Math.max(1, mod(stats?.[p.ability] ?? 10)) : p.maxFn(level, mod(stats?.car ?? 10)),
      die: p.dieFn?.(level),
      resetOn: level >= p.shortAt ? 'short' : 'long',
      ...(p.recoverOne ? { recoverOne: true } : {}),
    })));
}

const matches = (preset, resource) => preset.name === resource.name ||
  (preset.legacy && preset.legacy === resource.name);

export function resourceOptions(char) {
  const { valid, classes } = classInfo(char);
  const eligible = valid ? availablePresets(classes, char.stats) : [];
  const resources = char.resources || [];
  const rogue = valid && classes.find(c => c.name === 'Pícaro');
  return {
    sneakDice: rogue ? Math.ceil(rogue.level / 2) : 0,
    eligible,
    dice: Object.fromEntries(eligible.filter(p => p.die).map(p => [p.name, p.die])),
    available: eligible.filter(p => !resources.some(r => matches(p, r))),
    unrelated: resources.filter(r => CLASS_RESOURCE_PRESETS.some(p => matches(p, r)) &&
      !eligible.some(p => matches(p, r))),
  };
}

// Los rasgos comparten los mismos contadores que el panel de recursos.
export function resourceBalance(char, name) {
  const preset = resourceOptions(char).eligible.find(p => p.name === name);
  if (!preset) return null;
  const index = (char.resources || []).findIndex(r => matches(preset, r));
  const current = index < 0 ? preset.max : Math.min(preset.max, char.resources[index].current);
  return { ...preset, current, index };
}

export function inspirationPool(char) {
  if (!char) return null;
  if (!char.classLine && !char.shortClass) {
    // Las fichas antiguas sin clase solo pueden gastar un contador que ya tenían.
    return char.resources?.find(r => /^inspiración( bárdica)?$/i.test(r.name) && r.current > 0);
  }
  const pool = resourceBalance(char, 'Inspiración Bárdica');
  return pool?.current > 0 ? pool : null;
}

export function spendResource(char, name, cost) {
  const pool = resourceBalance(char, name);
  if (!pool || !Number.isInteger(cost) || cost < 1 || !(pool.current >= cost)) return null;
  const tracked = pool.index < 0 ? addResource(char, name) : char;
  const index = pool.index < 0 ? tracked.resources.length - 1 : pool.index;
  const resources = tracked.resources.map((r, i) => i !== index ? r : {
    ...r, current: pool.current - cost, max: pool.max, resetOn: pool.resetOn,
    ...(pool.recoverOne ? { recoverOne: true } : {}),
  });
  return { ...tracked, resources };
}

export function addResource(char, name) {
  const preset = resourceOptions(char).available.find(p => p.name === name);
  if (!preset) return char;
  const { max, resetOn, recoverOne } = preset;
  const resource = { name, max, current: max, resetOn, ...(recoverOne ? { recoverOne } : {}) };
  return { ...char, resources: [...(char.resources || []), resource] };
}

export function scaleResources(char, classes) {
  const eligible = availablePresets(classes, char.stats);
  return char.resources.map(resource => {
    const preset = eligible.find(p => matches(p, resource));
    if (!preset) return resource;
    const spent = Math.max(0, resource.max - resource.current);
    const { max, resetOn, recoverOne } = preset;
    return { ...resource, max, current: Math.max(0, max - spent), resetOn, ...(recoverOne ? { recoverOne } : {}) };
  });
}
