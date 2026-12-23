import { useLayoutEffect, useRef, useState } from 'react';
import { useGame } from '../../context/GameContext';
import { actionPlan, benefitTypes, endFeature, featureInputError, grantedNames, resolveSubclassAction, subclassKits, tempDistribution } from '../../utils/subclassActions';
import { isMeleeWeapon } from '../../utils/character';
import { isEncounterEnemy } from '../../utils/combatNavigation';
import AppSelect from '../AppSelect';
import Icon from '../Icon';

const labels = { temp: 'PG temporales', heal: 'Curación', damage: 'Daño', subtract: 'Reducción',
  bonus: 'Modificador', preserve: 'Reserva', land: 'Curación y daño', share: 'PG para repartir', surge: 'Oleada', portents: 'Portento' };

export default function SubclassActions({ hero, encounter, beforeApply, applyDamage, applyCondition }) {
  const { characters, activeCampaign, campaignState, replaceCharacters, updateCharacter, requestDiceRoll, toast } = useGame();
  const [form, select] = useState(null);
  const [busy, setBusy] = useState(false);
  const rolling = useRef(false);
  const fresh = useRef(null);
  const turn = encounter?.turnId || campaignState.liveTable?.turnId;
  const round = encounter?.round || campaignState.liveTable?.round;
  const member = activeCampaign?.role === 'member';
  const kits = subclassKits(hero);
  const spells = grantedNames(hero);
  const action = kits.flatMap(k => k.actions).find(a => a.key === form?.key);
  const plan = actionPlan(hero, action, { ...form, turn, round });
  const enemies = member ? [] : encounter?.entries.filter(e => isEncounterEnemy(e) && e.hp > 0) || [];
  const effects = Object.entries(hero.subclassEffects || {}).filter(([key, effect]) =>
    key !== 'darkness' || effect.id === hero.concentrationId);
  const target = enemies.find(e => e.id === form?.enemy);
  const allies = characters.filter(c => (!member || c.id === hero.id) && (!action?.ally || c.id !== hero.id) &&
    !c.dead && !c.deathSaves?.dead && (!encounter || encounter.entries.some(e => e.charId === c.id)));
  const needsTarget = action && !action.self && benefitTypes.includes(action.effect);
  const rollApplies = ['Golpe guiado', 'Ataque de precisión', 'Torcer la suerte', 'Suerte del Oscuro', 'Palabras cortantes'].includes(action?.title);
  const damageApplies = ['Campo protector', 'Bastión de la ley', 'Palabras cortantes', 'Yo ilusorio'].includes(action?.title);
  const multiple = action?.targets > 1 || action?.effect === 'preserve';
  const allocation = action?.effect === 'share' && form.rolls ? tempDistribution(action, form.rolls, form.shares, allies) : null;
  const stale = allocation && (form.turn !== turn || form.actor !== hero || form.campaign !== activeCampaign?.id);
  const error = plan.error || (stale && 'La ficha o el turno cambió. Cancela el reparto y vuelve a tirar.') ||
    allocation?.error || featureInputError(hero, action, form, enemies) ||
    (needsTarget && !allies.length ? 'El DM debe aplicar este rasgo a un aliado desde su mesa.'
    : needsTarget && !form.targets.length ? 'Elige a quién aplicar el efecto.'
      : needsTarget && form.targets.some(id => !allies.some(c => c.id === id)) ? 'Revisa los aliados seleccionados.'
      : action?.effect === 'inspire' && allies.find(c => c.id === form.targets[0])?.combatInspiration ? 'El aliado ya tiene inspiración.'
      : form?.enemy && !target ? 'Revisa el enemigo seleccionado.' : '');
  const patch = changes => select(old => ({ ...old, ...changes }));
  useLayoutEffect(() => {
    const version = {};
    fresh.current = version;
    return () => { fresh.current = null; };
  }, [characters, encounter, turn, round, activeCampaign?.id, member, form]);
  if (!kits.length) return null;

  const confirm = async () => {
    if (rolling.current || !action || error) return;
    const version = fresh.current;
    rolling.current = true;
    setBusy(true);
    try {
      const roll = allocation ? { rolls:form.rolls } : plan.dice.length
        ? await requestDiceRoll({ title: action.title, dice: plan.dice }) : { rolls: [] };
      if (!roll) return;
      if (!version || fresh.current !== version) return toast('La ficha o el turno cambió. Revisa el rasgo antes de repetir.', 'gold');
      if (action.effect === 'share' && !allocation) {
        patch({ rolls:roll.rolls, shares:{}, actor:hero, campaign:activeCampaign?.id, turn });
        return;
      }
      const id = crypto.randomUUID();
      const rollValue = form.roll === '' || form.roll == null ? undefined : Number(form.roll);
      const damageValue = form.damage === '' || form.damage == null ? undefined : Number(form.damage);
      const result = resolveSubclassAction(characters, hero.id, {
        ...form, id, turn, round, rolls: roll.rolls,
        ...(Number.isFinite(rollValue) ? { roll: rollValue } : {}),
        ...(Number.isFinite(damageValue) ? { damage: damageValue } : {}),
        ...(form.choice ? { choice: form.choice } : {}),
        ...(form.mechanismMode ? { mode: form.mechanismMode } : {}),
      }, enemies);
      if (result.error) return toast(result.error, 'danger');
      const affectsOthers = result.characters.some((c, i) => c.id !== hero.id && c !== characters[i]);
      if (member && (affectsOthers || target)) return toast('El DM debe resolver este objetivo.', 'gold');
      beforeApply?.(action.title, id);
      if (affectsOthers) {
        replaceCharacters(current => current === characters ? result.characters : current);
      } else if (!updateCharacter(hero.id, current => current === hero ? result.characters.find(c => c.id === hero.id) : current)) return;
      for (const hit of result.hits) if (hit.damage) applyDamage(hit.target, hit.damage, id);
      for (const item of result.conditions) applyCondition(item.id, item.condition, false);
      const applied = result.hits.map(hit => hit.target.name + ' · ' + hit.damage + ' de daño');
      toast(applied.length ? applied.join(' · ') : result.message, 'gold');
      select(null);
    } finally {
      rolling.current = false;
      setBusy(false);
    }
  };

  return (
    <details className="min-w-0 rounded-lg border border-accent-gold/30 bg-surface-1 px-md">
      <summary className="cursor-pointer py-sm text-accent-gold min-h-11">
        <span className="font-semibold">Rasgos de subclase</span>
        <span className="block text-body-sm text-text-secondary">{kits.map(k => k.sub).join(' · ')}</span>
      </summary>
      <div className="flex flex-col gap-sm pb-md text-body-sm">
        {effects.map(([key, effect]) => <div className="flex flex-wrap items-center justify-between gap-xs" key={key}>
          <span className="break-words text-accent-gold">{effect.title}{effect.label && ' · ' + effect.label} · {effect.remaining} rondas restantes</span>
          <button type="button" disabled={busy} className="min-h-11 rounded border border-outline/40 px-sm"
            onClick={() => {
              beforeApply?.('finalizar ' + effect.title, crypto.randomUUID());
              updateCharacter(hero.id, h => endFeature(h, key));
            }}>Finalizar {effect.title}</button>
        </div>)}
        {kits.map(k => (
          <section key={k.sub} className="space-y-xs">
            <h3 className="font-semibold">{k.sub} · {k.name} {k.level}</h3>
            {k.passive.map(line => <p className="text-text-secondary" key={line}>{line}</p>)}
            <div className="flex flex-wrap gap-xs">
              {k.actions.map(a => (
                <button key={a.key} type="button" disabled={busy} aria-pressed={a === action}
                  className={`min-h-11 rounded border px-sm text-left ${a === action ? 'border-accent-gold text-accent-gold' : 'border-outline/40 bg-surface-2'}`}
                  onClick={() => select(a === action ? null : { key: a.key, count: 1, targets: [], failed: [], critical: false, enemy: '', roll: '', damage: '', choice: '', mechanismMode: '' })}>
                  {a.title}{a.balance && <span className="ml-xs text-accent-gold">{a.balance.current}/{a.balance.max}</span>}
                </button>
              ))}
            </div>
          </section>
        ))}
        {spells.length > 0 && <p className="text-text-secondary">Siempre preparados · {spells.join(', ')}</p>}
        {action && <fieldset disabled={busy} className="min-w-0 space-y-sm rounded-lg border border-outline/40 bg-surface-2 p-sm">
          <legend className="px-xs font-semibold text-accent-gold">{action.title}</legend>
          <p>{action.hint}</p>
          {allocation && <div className="space-y-xs">
            <p className="text-accent-gold">Reserva · {allocation.left ?? allocation.budget} de {allocation.budget} PG disponibles</p>
            <p>Se conserva el valor más alto de PG temporales. El uso se gasta al confirmar.</p>
            {allies.map(c => <label key={c.id} className="flex items-center justify-between gap-xs">
              <span>{c.name} · {c.hp.temp || 0} actuales</span>
              <input type="number" min="0" max={allocation.budget} step="1" placeholder="0"
                className="min-h-11 w-20 rounded bg-surface-1 px-sm" value={form.shares[c.id] ?? ''}
                onChange={e => patch({ shares: { ...form.shares, [c.id]: e.target.value === '' ? 0 : e.target.valueAsNumber } })} />
            </label>)}
          </div>}
          {action.minutes && <p className="text-text-secondary">Hasta {action.minutes} min de juego. El reloj y las rondas de la mesa descuentan el tiempo. Puedes finalizarlo antes.</p>}
          {action.mode === 'sacred' && <AppSelect ariaLabel="Arma sagrada" value={form.weapon || ''}
            options={[{ value: '', label: 'Elegir arma' }, ...[...new Set(hero.attacks?.filter(isMeleeWeapon).map(a => a.name))].map(name => ({ value: name, label: name }))]}
            onChange={weapon => patch({ weapon })} />}
          {action.link && <label className="block">Criatura
            <input className="block w-full min-h-11 rounded bg-surface-1 px-sm" maxLength={60} value={form.link || ''}
              onChange={e => patch({ link: e.target.value })} /></label>}
          {['half','range'].includes(action.effect) && <label className="block">{action.effect === 'half' ? 'Daño antes de reducir' : 'Alcance en metros'}
            <input className="block w-full min-h-11 rounded bg-surface-1 px-sm" type="number" min="0" max="9999"
              step={action.effect === 'half' ? 1 : 'any'} value={form.value ?? ''}
              onChange={e => patch({ value: e.target.value === '' ? undefined : e.target.valueAsNumber })} /></label>}
          {action.mode === 'vow' && enemies.length > 0 && <AppSelect ariaLabel="Enemigo del voto" value={form.enemy}
            options={[{ value: '', label: 'Elegir enemigo' }, ...enemies.map(e => ({ value: e.id, label: e.name }))]}
            onChange={enemy => patch({ enemy })} />}
          {action.effect === 'condition' && applyCondition && enemies.length > 0 && <>
            {enemies.map(e => <label key={e.id} className="flex min-h-11 items-center gap-xs">
              <input type={action.area ? 'checkbox' : 'radio'} checked={form.failed.includes(e.id)}
                disabled={e.conditions?.includes(action.condition)}
                onChange={event => patch({ savedAll: false, failed: !event.target.checked ? form.failed.filter(id => id !== e.id)
                  : action.area ? [...form.failed, e.id] : [e.id] })} />
              {e.name} · {e.conditions?.includes(action.condition) ? 'Ya tiene el estado' : 'Falló la salvación'}
            </label>)}
            {action.area && <label className="flex min-h-11 items-center gap-xs">
              <input type="checkbox" checked={!!form.savedAll} onChange={e => patch({ failed: [], savedAll: e.target.checked })} />
              Todos se salvaron. Solo gastar el uso.
            </label>}
          </>}
          {action.title === 'Torcer la suerte' && <AppSelect ariaLabel="Efecto de Torcer la suerte" value={form.choice || ''}
            options={[{ value: '', label: 'Elegir suma o resta' }, { value: 'bonus', label: 'Sumar el resultado' }, { value: 'penalty', label: 'Restar el resultado' }]}
            onChange={choice => patch({ choice })} />}
          {action.title === 'Restaurar el equilibrio' && <AppSelect ariaLabel="Modo a anular" value={form.mechanismMode || ''}
            options={[{ value: '', label: 'Elegir ventaja o desventaja a anular' }, { value: 'adv', label: 'Anular ventaja' }, { value: 'dis', label: 'Anular desventaja' }]}
            onChange={mechanismMode => patch({ mechanismMode })} />}
          {rollApplies && <label className="block">Resultado de la tirada objetivo (opcional)
            <input className="block w-full min-h-11 rounded bg-surface-1 px-sm" type="number" step="any" value={form.roll ?? ''}
              onChange={e => patch({ roll: e.target.value === '' ? '' : e.target.valueAsNumber })} /></label>}
          {damageApplies && <label className="block">Daño pendiente del objetivo (opcional)
            <input className="block w-full min-h-11 rounded bg-surface-1 px-sm" type="number" min="0" max="9999" value={form.damage ?? ''}
              onChange={e => patch({ damage: e.target.value === '' ? '' : e.target.valueAsNumber })} /></label>}
          {action.variable && <AppSelect ariaLabel="Cantidad de dados" value={form.count}
            options={Array.from({ length: action.variable }, (_, i) => ({ value: i + 1, label: (i + 1) + ' × d' + action.dice[0] }))}
            onChange={count => patch({ count: Number(count) })} />}
          {needsTarget && (multiple ? <>
            <p className="text-text-secondary">{action.effect === 'preserve' ? 'Se curan en el orden que marques hasta agotar la reserva.' : 'Elige hasta ' + action.targets + ' aliados.'}</p>
            {allies.map(c => <label key={c.id} className="flex min-h-11 items-center gap-xs">
              <input type="checkbox" checked={form.targets.includes(c.id)} onChange={e => patch({ targets: e.target.checked
                ? [...form.targets, c.id] : form.targets.filter(id => id !== c.id) })}
                disabled={!form.targets.includes(c.id) && form.targets.length >= action.targets} />
              {c.name} · {c.hp.current}/{c.hp.max}
            </label>)}
          </> : <AppSelect ariaLabel="Objetivo del rasgo" value={form.targets[0] || ''}
            options={[{ value: '', label: 'Elegir objetivo' }, ...allies.map(c => ({ value: c.id, label: c.name + ' · ' + c.hp.current + '/' + c.hp.max + ' PG' }))]}
            onChange={id => patch({ targets: id ? [id] : [] })} />)}
          {plan.canCrit && <label className="flex min-h-11 items-center gap-xs">
            <input type="checkbox" checked={form.critical} onChange={e => patch({ critical: e.target.checked })} /> Impacto crítico
          </label>}
          {action.types?.length > 1 && <AppSelect ariaLabel="Tipo de daño del rasgo" value={form.damageType || action.types[0]}
            options={action.types.map(value => ({value, label:value}))} onChange={damageType => patch({ damageType })} />}
          {applyDamage && action.areaDamage && enemies.length > 0 && <>
            <p>Marca a quienes estén en el área. Se aplica una sola tirada y se tienen en cuenta las defensas registradas.</p>
            {enemies.map(enemy => <div key={enemy.id} className="space-y-xs">
              <span>{enemy.name}</span>
              <AppSelect ariaLabel={'Salvación de ' + enemy.name} value={form.saves?.[enemy.id] || ''}
                options={[{ value:'', label:'No aplicar' }, { value:'failed', label:'Falló · Daño completo' }, { value:'saved', label:'Superó · Mitad de daño' }]}
                onChange={outcome => patch({ saves: { ...form.saves, [enemy.id]: outcome } })} />
            </div>)}
          </>}
          {applyDamage && !member && !action.areaDamage && ['damage', 'half'].includes(action.effect) && <AppSelect ariaLabel="Aplicar daño del rasgo" value={form.enemy}
            options={[{ value: '', label: 'Solo calcular daño' }, ...enemies.map(e => ({ value: e.id, label: 'Daño completo a ' + e.name }))]}
            onChange={enemy => patch({ enemy })} />}
          {target && action.effect === 'damage' && <p>Confirma el impacto o el fallo de la salvación. {action.types ? 'Se aplican las defensas registradas del enemigo.' : 'Si necesitas ajustar el daño, elige «Solo calcular daño».'}</p>}
          {!plan.error && labels[action.effect] && <p className="text-accent-gold">{labels[action.effect]} · {action.effect === 'land' ? action.dice.length + 'd6 por efecto' : plan.formula}</p>}
          {action.pool && <p>{action.pool} · Gasta {plan.cost ?? action.cost * form.count} · Disponibles {action.balance?.current ?? 0}</p>}
          {error && <p role="status" className="text-accent-gold">{error}</p>}
          <div className="flex flex-wrap gap-xs">
            <button type="button" className="inline-flex min-h-11 items-center gap-xs rounded bg-accent-gold px-sm font-semibold text-on-accent-gold disabled:opacity-40"
              disabled={Boolean(error) || busy} onClick={confirm}>
              <Icon name={plan.dice?.length && !allocation ? 'casino' : 'check'} size={16} />
              {allocation ? 'Confirmar reparto' : action.effect === 'share' ? 'Tirar y repartir' : plan.dice?.length ? 'Tirar y aplicar' : 'Usar rasgo'}
            </button>
            <button type="button" className="min-h-11 px-sm" onClick={() => select(null)}>Cancelar</button>
          </div>
        </fieldset>}
        {hero.lastFeature && <p role="status" className="text-text-secondary">Último uso · {hero.lastFeature.message}</p>}
      </div>
    </details>
  );
}
