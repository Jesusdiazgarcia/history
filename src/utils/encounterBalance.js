import {
  characterPactSlots, characterSpellSlots, effectiveCurrentHp, effectiveMaxHp,
  effectiveRollMode, evaluateEncounter,
} from './character';
import { isEncounterEnemy } from './combatNavigation';

const clamp = value => Math.max(0, Math.min(1, value));

function readiness(hero) {
  const { cannotAct, mode } = effectiveRollMode(hero, 'attack');
  const max = effectiveMaxHp(hero);
  const knownHp = hero.hp?.max > 0 && hero.hp.current != null;
  const hp = effectiveCurrentHp(hero);
  const health = knownHp ? clamp((hp + Math.max(0, Number(hero.hp.temp) || 0)) / max) : 1;
  const slots = [...Object.entries(characterSpellSlots(hero)), [hero.pactLevel, characterPactSlots(hero)]];
  let spellMax = 0, spellLeft = 0;
  for (const [level, pool] of slots) {
    if (!Array.isArray(pool)) continue;
    const cost = Number(level) || 1;
    spellMax += pool.length * cost;
    spellLeft += pool.filter(Boolean).length * cost;
  }
  const pools = [];
  const info = [knownHp ? hp + '/' + max + ' PG' : 'PG sin registrar'];
  if (knownHp && hero.hp.temp > 0) info.push('+' + hero.hp.temp + ' temporales');
  if (spellMax) {
    pools.push(spellLeft / spellMax);
    info.push('magia ' + Math.round(spellLeft / spellMax * 100) + '%');
  }
  const uses = [
    ...(hero.resources || []).map(r => [r.current, r.max]),
    ...(hero.traits || []).map(r => [r.uses, r.maxUses]),
  ].filter(([left, total]) => total > 0 && left != null && Number.isFinite(Number(left)));
  if (uses.length) {
    const ratio = uses.reduce((n, [left, total]) => n + clamp(left / total), 0) / uses.length;
    pools.push(ratio);
    info.push('usos ' + Math.round(ratio * 100) + '%');
  }
  const remaining = pools.length ? pools.reduce((a, b) => a + b, 0) / pools.length : 1;
  const out = cannotAct || hero.exhaustion >= 6 || hero.dead === true;
  if (hero.exhaustion) info.push('agotamiento ' + hero.exhaustion);
  if (out) info.push('sin acción');
  else if (mode === 'dis') info.push('desventaja');
  // Heurística de preparación. Solo modifica los umbrales de la previsión.
  const capacity = out ? 0 : (0.4 + 0.6 * health) * (0.7 + 0.3 * remaining)
    * (mode === 'dis' ? 0.8 : 1) * (1 - 0.05 * (hero.exhaustion || 0));
  return { name: hero.name, level: hero.level || 1, capacity, info: info.join(' · ') };
}

export function balanceEncounter(heroes, enemies) {
  const party = heroes.map(readiness);
  const ready = party.filter(h => h.capacity > 0);
  const active = enemies.filter(e => isEncounterEnemy({ kind: 'npc', ...e })
    && (e.hp == null || e.hp === '' || Number(e.hp) > 0));
  const missing = active.filter(e => !(Number(e.xp) > 0)).length;
  const base = evaluateEncounter(party, active);
  const current = evaluateEncounter(ready, active, h => h.capacity);
  const issue = !party.length ? 'Sin grupo' : !active.length ? 'Sin enemigos'
    : !ready.length ? 'Nadie puede actuar' : missing ? 'Faltan PX' : '';
  let tip = '';
  if (!party.length) tip = 'Marca los personajes presentes en la sesión.';
  else if (!active.length) tip = 'Añade enemigos para estimar el reto.';
  else if (!ready.length) tip = 'Revisa los PG y las condiciones antes de continuar.';
  else if (missing) tip = 'Sin PX positivos en ' + missing + ' de ' + active.length + '. Revisa las fichas para estimar el reto.';
  else if (current.difficulty === 'Mortal') {
    tip = 'Considera dar un descanso al grupo o reducir el daño enemigo.';
    if (active.length > 1) {
      const sorted = [...active].sort((a, b) => a.xp - b.xp);
      const next = evaluateEncounter(ready, sorted.slice(1), h => h.capacity);
      tip = 'Si reservas un ' + sorted[0].name + ' para otra oleada, el reto inicial sería ' + next.difficulty.toLowerCase() + '.';
    }
  } else if (ready.length >= 5 && active.length === 1) tip = 'El grupo tiene ventaja en número de turnos. Considera una segunda fase.';
  else if (active.length > ready.length * 2) tip = 'Los enemigos tienen más del doble de turnos. Prueba a dividirlos en oleadas.';
  else if (current.difficulty !== base.difficulty) tip = 'El desgaste eleva el riesgo. Un descanso puede cambiar la previsión.';
  return { party, count: active.length, available: ready.length, base, current, issue, tip };
}
