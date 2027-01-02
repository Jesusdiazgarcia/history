import { damagePool, effectiveSpeedMeters, effectiveRollMode, parseClassLevels, profBonus } from './character';
import { measure, point, boardSize, visibleOnMap } from './tactics';
import { inspirationPool } from './classResources';
import { hasFeat } from './featRules';

export function actorState(hero, entry) {
  return { ...hero, conditions: [...new Set([...(hero?.conditions || []), ...(entry?.conditions || [])])] };
}

export function canAct(hero, entry) {
  const state = actorState(hero,entry);
  return !hero?.dead && !hero?.deathSaves?.dead && (hero?.hp?.current ?? entry?.hp ?? 1) > 0 &&
    !effectiveRollMode(state,'attack').cannotAct;
}

export function visibleTargets(table) {
  const visible = (table?.combatants || []).filter(t => t.kind === 'hero' || visibleOnMap(table.map, t.id));
  return {
    visible,
    enemies: visible.filter(t => t.kind === 'enemy' && !t.protectedTarget && t.healthStatus !== 'Caído'),
  };
}

export function remainingMovement(hero, entry) {
  if (entry.movementUsed || !canAct(hero,entry)) return 0;
  const speed = effectiveSpeedMeters(actorState(hero || entry,entry));
  return Math.max(0, speed - (entry.movedMeters || 0));
}

// La acción queda gastada desde el primer ataque. Solo los ataques de esa
// misma acción pueden continuar. Una partida antigua con acción usada y sin
// contador nunca concede golpes nuevos.
export function remainingAttacks(hero, entry) {
  if (!entry || !canAct(hero,entry)) return 0;
  if (entry.actionUsed && !(Number.isInteger(entry.attacksUsed) && entry.attacksUsed > 0)) return 0;
  const line = String(hero?.classLine || hero?.shortClass || '').trim();
  const single = !line.includes('/') && !/\d+$/.test(line);
  const classes = parseClassLevels(single ? line + ' ' + hero?.level : line, [
    'Guerrero','Guerrera','Bárbaro','Bárbara','Explorador','Exploradora','Monje','Monja','Paladín','Paladina','Bardo','Barda',
  ]);
  let limit = 1;
  for (const {name,level,subclass} of classes) {
    if (name.startsWith('Bard')) {
      if (level >= 6 && /^(Colegio del )?Valor$/i.test(subclass)) limit = Math.max(limit,2);
    } else if (name.startsWith('Guerrer') && level >= 11) limit = Math.max(limit,level >= 20 ? 4 : 3);
    else if (level >= 5) limit = Math.max(limit,2);
  }
  return Math.max(0,limit - (entry.actionUsed ? entry.attacksUsed : 0));
}

export function applyAttack(entry, pool, hit, turnId, spendAction = true) {
  return {
    ...entry,
    ...(spendAction ? {actionUsed:true, attacksUsed:entry.actionUsed ? entry.attacksUsed + 1 : 1} : {}),
    ...(hit && pool.sneak ? {sneakUsed:true} : {}),
    ...(hit && pool.greatWeaponMaster ? {lastGreatWeaponMasterTurn:turnId} : {}),
    ...(hit && pool.charger ? {lastChargerTurn:turnId} : {}),
  };
}

export function turnActions(hero, entry, { enemies, allies, spells, tradable }) {
  if (!canAct(hero,entry)) return [];
  const actions = [];
  if (enemies && hero.attacks?.length && remainingAttacks(hero,entry)) actions.push('attack');
  if (spells.length) actions.push('spell');
  if (remainingMovement(hero,entry) > 0) actions.push('move');
  if (!entry.actionUsed) {
    actions.push('dodge');
    if (allies) actions.push('help');
    if (hero.inventory?.some(item => (item.quantity ?? 1) > 0)) actions.push('item');
    actions.push('other');
  }
  if (!entry.bonusActionUsed) {
    if (allies && inspirationPool(hero)) actions.push('inspire');
    actions.push('bonus');
  }
  if (allies && tradable.length) actions.push('trade');
  return actions;
}

export function extraDamage(raw) {
  const formula = String(raw || '').trim().replace(/^\+/, '');
  return /^(?:(?:[1-9]|1[0-5])?d(?:4|6|8|10|12|20)|[1-9]\d?)$/i.test(formula) ? formula : '';
}

export function sneakDice(hero, entry, attack) {
  if (!attack || entry?.sneakUsed || attack.bonusSource === 'spell' ||
      effectiveRollMode(actorState(hero,entry),'attack').mode==='dis') return '';
  const level = parseClassLevels(hero?.classLine,['Pícaro','Pícara'])[0]?.level;
  if (!level || (!attack.finesse && !attack.ranged &&
    !/daga|estoque|arco|ballesta|espada corta|cimitarra|látigo|honda|dardo|rapier|sutil|distancia/i.test(attack.name))) return '';
  return Math.ceil(level / 2) + 'd6';
}

export function attackDamage(hero, entry, attack, sneak = false, terrain, turnId = entry?.currentTurnId, targetId) {
  const extras = [];
  const enchanted = extraDamage(entry?.weaponBonuses?.[attack?.name]);
  if (enchanted) extras.push({label:'Arma encantada', formula:enchanted});
  const rage = entry?.rage || hero?.subclassEffects?.rage || entry?.effects?.some(e=>/^furia$/i.test(e.name) && !e.damage) || hero?.conditions?.includes('Furia');
  const barbarian = rage && parseClassLevels(hero?.classLine,['Bárbaro','Bárbara'])[0]?.level;
  if (barbarian && (attack?.ability==='fue' || /hacha|martillo|mandoble|maza|espada larga|alabarda/i.test(attack?.name)) &&
      attack?.bonusSource!=='spell' && !attack?.ranged) {
    extras.push({label:'Furia',formula:String(barbarian>=16 ? 4 : barbarian>=9 ? 3 : 2)});
  }
  const effects = entry?.damageEffects || entry?.effects?.map(e => e.damage) || [];
  for (const raw of effects) {
    const formula = extraDamage(raw);
    if (formula) extras.push({label:'Efecto',formula});
  }
  const dice = sneak && sneakDice(hero,entry,attack);
  if (dice) extras.push({label:'Furtivo', formula:dice});
  const weaponName = String(attack?.name || '').toLowerCase();
  const heavyWeapon = Boolean(attack?.heavy) || /gran hacha|greataxe|espada a dos manos|mandoble|greatsword|maul|martillo pesado|alabarda|halberd|glaive|pica|arco largo|longbow|ballesta pesada|heavy crossbow/.test(weaponName);
  const meleeWeapon = !attack?.ranged && !/arco|ballesta|honda|dardo|descarga|rayo/i.test(weaponName);
  if (hasFeat(hero, 'gran-maestro-armas') && heavyWeapon && turnId != null && entry?.lastGreatWeaponMasterTurn !== turnId) {
    extras.push({ label: 'Gran maestro de armas', formula: String(profBonus(hero.level)) });
  }
  const route = entry?.lastMoveRoute || [];
  const {cols}=boardSize(terrain);
  const steps = route.slice(1).map((tile, index) => {
    const [x, y] = point(route[index],cols);
    const [nextX, nextY] = point(tile,cols);
    return [nextX - x, nextY - y];
  });
  const lastTile = route.at(-1);
  const targetTile = targetId ? terrain?.tokens?.find(token => token.id === targetId)?.tile : entry?.targetTile;
  const [lastX, lastY] = point(lastTile,cols);
  const [targetX, targetY] = point(targetTile,cols);
  const [stepX, stepY] = steps.at(-1) || [];
  const targetXDelta = targetX - lastX;
  const targetYDelta = targetY - lastY;
  const aimedAtTarget = Number.isFinite(targetXDelta) && stepX * targetXDelta + stepY * targetYDelta > 0 &&
    stepX * targetYDelta === stepY * targetXDelta;
  const straightCharge = steps.length >= 2 && aimedAtTarget &&
    steps.every(([dx, dy]) => dx === steps[0][0] && dy === steps[0][1]);
  if (hasFeat(hero, 'cargador') && meleeWeapon && straightCharge && Number(entry?.movedMeters) >= 3 && turnId != null &&
      entry?.lastChargerTurn !== turnId) extras.push({ label: 'Cargador', formula: '1d8' });
  const formula = [attack?.dmg, ...extras.map(e=>e.formula)].join('+');
  return { formula, extras, notation: damagePool(formula)?.notation, sneak: !!dice,
    greatWeaponMaster: extras.some(extra => extra.label === 'Gran maestro de armas'),
    charger: extras.some(extra => extra.label === 'Cargador') };
}

const abilities = { fuerza:'fue', destreza:'des', constitución:'con', inteligencia:'int', sabiduría:'sab', carisma:'car' };
export function spellSave(spell) {
  const ability = spell?.desc?.match(/salvaci[oó]n de (fuerza|destreza|constitución|inteligencia|sabiduría|carisma)/i)?.[1];
  return abilities[ability?.toLowerCase()];
}

export function opportunityTargets(entries, move, terrain) {
  const path = [move.positions.get(move.id), ...move.route.path];
  return entries.filter(e=>e.kind==='hero' && move.positions.has(e.id) && path.some((tile,i)=>{
    const origin = move.positions.get(e.id);
    return i>0 && measure(origin,path[i-1],terrain)===1.5 && measure(origin,tile,terrain)>1.5;
  }));
}
