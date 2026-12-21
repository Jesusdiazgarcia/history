import { CLASSES } from '../data/dndData';
import { classAdvances } from '../data/classAdvances';
import { asiLevelsForClass, MAX_LEVEL, parseClassLevels } from './character';
import { advancementLine } from './progression';
import { portraitClass } from './gameArt';

const ASI_PATTERN = /mejora de caracter|dote/i;

function benefitsForLevel(name, level, subclass, classLevel, priorClasses = []) {
  const previousClasses = [
    ...priorClasses,
    { name, level: Math.max(0, level - 1), subclass },
  ];
  const benefits = classAdvances(name, level, previousClasses);
  if (asiLevelsForClass(name).includes(level)) {
    benefits.push([
      'Mejora de característica o dote',
      'Aumenta una característica o elige una dote para tu personaje.',
    ]);
  }
  const seen = new Set();
  return benefits
    .filter(([title]) => {
      if (!title || seen.has(title)) return false;
      seen.add(title);
      return true;
    })
    .map(([title, desc], index) => ({
      id: `${name}-${level}-${index}-${title}`,
      level,
      title,
      desc,
      unlocked: level <= classLevel,
      isAsi: ASI_PATTERN.test(title),
      classLevel,
      className: name,
    }));
}

export function buildProgressionTree(hero) {
  const classNames = CLASSES.map((definition) => definition.name);
  const parsed = parseClassLevels(advancementLine(hero?.classLine, ''), classNames);
  const fallbackName = portraitClass(hero);
  const classes = parsed.length
    ? parsed
    : fallbackName
      ? [{ name: fallbackName, level: Math.max(1, Number(hero?.level) || 1), subclass: '' }]
      : [];

  const used = Math.max(Number(hero?.level) || 0, classes.reduce((sum, c) => sum + c.level, 0));
  const remaining = Math.max(0, MAX_LEVEL - used);
  const branches = classes.map(({ name, level, subclass }, branchIndex) => {
    const nodes = [];
    for (let lvl = 1; lvl <= Math.min(MAX_LEVEL, level + remaining); lvl += 1) {
      // Para los niveles futuros cuentan también las clases añadidas después.
      const priorClasses = lvl > level ? classes.filter(c => c.name !== name) : classes.slice(0, branchIndex);
      nodes.push(...benefitsForLevel(name, lvl, subclass, level, priorClasses));
    }
    return {
      name,
      subclass: subclass || '',
      level,
      nodes,
      unlockedCount: nodes.filter((node) => node.unlocked).length,
    };
  });

  const traitNodes = (Array.isArray(hero?.traits) ? hero.traits : [])
    .filter((trait) => trait && typeof trait.name === 'string' && trait.name.trim())
    .map((trait, index) => ({
      id: `trait-${index}-${trait.name}`,
      level: null,
      title: trait.name,
      desc: trait.desc || 'Rasgo del personaje.',
      unlocked: true,
      className: 'Personaje',
    }));

  const allNodes = branches.flatMap((branch) => branch.nodes);
  const unlocked = allNodes.filter((node) => node.unlocked).length + traitNodes.length;
  const next = branches.flatMap(({ nodes }) => {
    const first = nodes.find(node => !node.unlocked);
    return first ? nodes.filter(node => node.level === first.level) : [];
  });

  return {
    branches,
    traits: traitNodes,
    unlocked,
    total: allNodes.length + traitNodes.length,
    next,
  };
}
