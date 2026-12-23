import { subclassKits } from './subclassActions';

// Reúne los rasgos que pueden modificar una tirada o una reducción de daño ya resueltos.
// El llamador pide los dados con actionPlan y confirma con resolveSubclassAction.
export function modifierOptionsFor(hero, context = {}) {
  if (!hero || hero.dead || hero.deathSaves?.dead) return [];
  const kind = context.kind;
  const self = Boolean(context.self);
  const mode = context.mode || 'normal';
  const actions = subclassKits(hero).flatMap(k => k.actions);
  const options = [];
  const add = (title, config) => {
    const action = actions.find(item => item.title === title);
    if (!action) return;
    const count = config.count || 1;
    const cost = Math.max(1, action.cost || 1) * count;
    if (!action.balance || !(action.balance.current >= cost)) return;
    options.push({ heroId: hero.id, action, actionKey: action.key, needsReaction: Boolean(config.needsReaction),
      choices: config.choices || [], applyTo: config.applyTo || 'roll', count, maxCount: config.maxCount || 1,
      label: action.title, balance: action.balance });
  };

  if (kind === 'attack' && (context.missed || context.allowUnconfirmedMiss) && !context.critical && !context.fumble) {
    add('Golpe guiado', { needsReaction: !self });
    if (self) add('Ataque de precisión', { needsReaction: false });
  }
  if (kind === 'attack' && !self && context.succeeded) {
    add('Palabras cortantes', { needsReaction: true, applyTo: 'roll' });
  }
  if (kind === 'ability' && !self && context.succeeded) {
    add('Palabras cortantes', { needsReaction: true, applyTo: 'roll' });
  }
  if (!self && ['attack', 'ability', 'save'].includes(kind)) {
    add('Torcer la suerte', { needsReaction: true, choices: ['bonus', 'penalty'], applyTo: 'roll' });
  }
  if (self && ['ability', 'save'].includes(kind)) {
    add('Suerte del Oscuro', { needsReaction: false, applyTo: 'roll' });
  }
  if (kind === 'damage') {
    add('Palabras cortantes', { needsReaction: true, applyTo: 'damage' });
    add('Campo protector', { needsReaction: true, applyTo: 'damage' });
    const bastion = actions.find(item => item.title === 'Bastión de la ley');
    if (bastion?.balance?.current >= 1) {
      add('Bastión de la ley', { needsReaction: false, applyTo: 'damage',
        maxCount: Math.min(bastion.variable || 1, bastion.balance.current) });
    }
    if (self && context.incomingAttack) {
      add('Yo ilusorio', { needsReaction: true, applyTo: 'damage' });
    }
  }
  if (context.beforeRoll && ['attack', 'ability', 'save'].includes(kind) && mode !== 'normal') {
    add('Restaurar el equilibrio', { needsReaction: true, applyTo: 'mode' });
  }
  return options;
}

export function modifierLabel(option, choice = '') {
  if (choice === 'bonus') return option.action.title + ' · sumar';
  if (choice === 'penalty') return option.action.title + ' · restar';
  return option.action.title;
}

export function attackStillHits(natural, total, targetArmorClass, critical = false) {
  if (natural === 1) return false;
  if (natural === 20 || critical) return true;
  return total >= targetArmorClass;
}
