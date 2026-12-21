import { useMemo, useState } from 'react';
import Icon from './Icon';
import { useGame } from '../context/GameContext';
import {
  COOPERATIVE_KINDS,
  createCooperativeAction,
  normalizeCooperativeActions,
  setCooperativeStatus,
  toggleCooperativeReady,
} from '../utils/cooperativeActions';
import { appendCampaignActivity } from '../utils/campaignInteractions';

const STATUS_LABEL = {
  preparada: 'Preparada',
  aprobada: 'En curso',
  lista: 'Lista',
  resuelta: 'Resuelta',
  cancelada: 'Cancelada',
};

const EMPTY_FORM = {
  kind: 'combined',
  allyId: '',
  targetName: '',
  title: '',
  detail: '',
};

export default function CooperativeActions({
  selectedCharacter,
  heroes = [],
  liveCombatants = [],
  readOnly = false,
}) {
  const { campaignState, updateCampaignState, toast, combatUserId, activeCampaign } = useGame();
  const session = campaignState.liveTable && campaignState.combatSession;
  const linked = session && session.mode !== 'manual';
  const device = activeCampaign?.isRemote ? combatUserId : localStorage.getItem('dd5e-combat-device');
  const canWrite = !readOnly && selectedCharacter && (!linked || (device && session.claims[selectedCharacter.id] === device));
  const [form, setForm] = useState(EMPTY_FORM);
  const stored = useMemo(
    () => normalizeCooperativeActions(campaignState?.cooperativeActions),
    [campaignState?.cooperativeActions],
  );
  const actions = stored.filter(a => !a.sessionId || a.sessionId === session?.id).map(a =>
    session?.teamPlan?.id === a.id ? session.teamPlan : session?.teamReviewed?.[a.id] ? { ...a, status: session.teamReviewed[a.id] } : a);
  const active = actions.filter((action) => !['resuelta', 'cancelada'].includes(action.status));
  const recent = actions.filter((action) => ['resuelta', 'cancelada'].includes(action.status)).slice(0, 5);
  const allies = heroes.filter((hero) => hero && hero.id !== selectedCharacter?.id &&
    (!linked || campaignState.liveTable.combatants.some(c => c.characterId === hero.id)));
  const enemies = liveCombatants.filter((combatant) => combatant.kind === 'enemy' && !combatant.protectedTarget && combatant.healthStatus !== 'Caído');
  const enemy = enemies.find(c => c.id === form.targetId);
  const selectedAlly = allies.find((hero) => hero.id === form.allyId) || allies[0] || null;
  const kindMeta = COOPERATIVE_KINDS[form.kind] || COOPERATIVE_KINDS.combined;

  const changeKind = (kind) => setForm((current) => ({ ...current, kind }));
  const updateField = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const addAction = (event) => {
    event.preventDefault();
    if (!canWrite) return;
    if (active.length >= 24) return toast('Resuelve o cancela un plan antes de crear otro.', 'danger');
    const action = createCooperativeAction({
      kind: form.kind,
      title: form.title,
      detail: form.detail,
      leaderId: selectedCharacter.id,
      leaderName: selectedCharacter.name,
      allyId: form.kind === 'strategy' ? '' : selectedAlly?.id,
      allyName: form.kind === 'strategy' ? '' : selectedAlly?.name,
      sessionId: linked ? session.id : '',
      targetId: form.kind === 'combined' ? enemy?.id : '',
      targetName: form.kind === 'combined' ? (linked || enemies.length ? enemy?.name : form.targetName) : '',
    });
    if (!action) {
      toast(
        form.kind === 'combined'
          ? 'Elige un aliado y escribe o elige un objetivo para el ataque combinado.'
          : form.kind === 'assist'
            ? 'Elige un aliado para asistir.'
            : 'Escribe un nombre o detalle para la estrategia.',
        'danger',
      );
      return;
    }
    updateCampaignState((current) => ({
      cooperativeActions: [action, ...normalizeCooperativeActions(current.cooperativeActions)
        .sort((a,b) => Number(active.some(item => item.id === b.id)) - Number(active.some(item => item.id === a.id)))].slice(0, 24),
      campaignActivity: appendCampaignActivity(current.campaignActivity, {
        actor: selectedCharacter.name,
        action: `preparó ${kindMeta.label.toLowerCase()}`,
      }),
    }));
    setForm({ ...EMPTY_FORM, kind: form.kind });
    toast(`${kindMeta.label} preparada.`, 'heal');
  };

  const toggleReady = (action) => {
    if (!canWrite) return;
    updateCampaignState((current) => ({
      cooperativeActions: toggleCooperativeReady(
        normalizeCooperativeActions(current.cooperativeActions),
        action.id,
        selectedCharacter.id,
      ),
    }));
  };

  const changeStatus = (action, status) => {
    if (!canWrite) return;
    updateCampaignState((current) => ({
      cooperativeActions: setCooperativeStatus(
        normalizeCooperativeActions(current.cooperativeActions),
        action.id,
        status,
        selectedCharacter.id,
      ),
      campaignActivity: appendCampaignActivity(current.campaignActivity, {
        actor: selectedCharacter.name,
        action: status === 'resuelta'
          ? `resolvió ${action.title}`
          : `canceló ${action.title}`,
      }),
    }));
    toast(status === 'resuelta' ? `${action.title} resuelta.` : `${action.title} cancelada.`, status === 'resuelta' ? 'heal' : 'gold');
  };

  return (
    <section className="rounded-lg border border-semantic-magic/30 bg-surface-1 p-md">
      <div className="flex flex-wrap items-start justify-between gap-xs">
        <div>
          <h2 className="epic-heading flex items-center gap-xs text-title-md text-semantic-magic">
            <Icon name="handshake" size={19} /> Acciones cooperativas
          </h2>
          <p className="mt-xs text-body-sm text-text-secondary">
            Preparad ataques combinados, asistid a un compañero y coordinad la estrategia del grupo.
          </p>
        </div>
        <span className="rounded-full bg-surface-2 px-sm py-xs text-label-sm text-text-muted">
          {active.length} activas
        </span>
      </div>

      {canWrite && <details>
        <summary className="cursor-pointer py-sm text-label-sm text-accent-gold">Preparar una acción</summary>
        <form onSubmit={addAction} className="mt-sm flex flex-col gap-xs rounded-lg border-subtle bg-surface-2 p-sm">
          <div className="grid grid-cols-1 gap-xs sm:grid-cols-3" role="group" aria-label="Tipo de acción cooperativa">
            {Object.entries(COOPERATIVE_KINDS).map(([id, meta]) => (
              <button
                key={id}
                type="button"
                onClick={() => changeKind(id)}
                aria-pressed={form.kind === id}
                className={`flex min-h-11 items-center gap-xs rounded border px-sm text-left text-label-sm font-semibold ${
                  form.kind === id
                    ? 'border-semantic-magic bg-semantic-magic/15 text-semantic-magic'
                    : 'border-outline/30 bg-surface-1 text-text-secondary'
                }`}
              >
                <Icon name={meta.icon} size={16} />
                {meta.label}
              </button>
            ))}
          </div>
          <p className="text-label-sm text-text-muted">{linked ? kindMeta.description : 'Plan manual para coordinarse. Las tiradas y los efectos se resuelven en la mesa.'}</p>
          <div className="grid grid-cols-1 gap-xs sm:grid-cols-2">
            {form.kind !== 'strategy' && (
              <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
                Compañero
                <select
                  value={selectedAlly?.id || ''}
                  onChange={(event) => updateField('allyId', event.target.value)}
                  className="min-h-11 rounded bg-surface-1 px-sm text-body-sm text-text-primary"
                >
                  {allies.length === 0 && <option value="">Sin aliados presentes</option>}
                  {allies.map((hero) => (
                    <option key={hero.id} value={hero.id}>{hero.name}</option>
                  ))}
                </select>
              </label>
            )}
            {form.kind === 'combined' && (
              <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
                Objetivo
                {linked || enemies.length > 0 ? (
                  <select
                    value={form.targetId || ''}
                    onChange={(event) => updateField('targetId', event.target.value)}
                    className="min-h-11 rounded bg-surface-1 px-sm text-body-sm text-text-primary"
                  >
                    <option value="">Elige un enemigo</option>
                    {enemies.map((enemy) => (
                      <option key={enemy.id} value={enemy.id}>{enemy.name}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={form.targetName}
                    onChange={(event) => updateField('targetName', event.target.value)}
                    placeholder="Ej. Ogro de la puerta"
                    className="min-h-11 rounded bg-surface-1 px-sm text-body-sm text-text-primary"
                  />
                )}
              </label>
            )}
          </div>
          <div className="grid grid-cols-1 gap-xs sm:grid-cols-2">
            <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
              Nombre del plan
              <input
                value={form.title}
                onChange={(event) => updateField('title', event.target.value)}
                placeholder={kindMeta.label}
                maxLength={80}
                className="min-h-11 rounded bg-surface-1 px-sm text-body-sm text-text-primary"
              />
            </label>
            <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
              Detalle
              <input
                value={form.detail}
                onChange={(event) => updateField('detail', event.target.value)}
                placeholder="Ej. Flanqueamos y atacamos a la vez"
                maxLength={160}
                className="min-h-11 rounded bg-surface-1 px-sm text-body-sm text-text-primary"
              />
            </label>
          </div>
          <button
            type="submit"
            className="min-h-11 rounded bg-semantic-magic px-md text-label-sm font-semibold text-white"
          >
            Preparar acción
          </button>
        </form>
      </details>}

      {active.length > 0 && (
        <ul className="mt-sm flex flex-col gap-xs">
          {active.map((action) => {
            const meta = COOPERATIVE_KINDS[action.kind];
            const isReady = selectedCharacter && action.readyBy.includes(selectedCharacter.id);
            const canReady = selectedCharacter && [action.leaderId, action.allyId].includes(selectedCharacter.id);
            return (
              <li key={action.id} className="rounded-lg border border-outline/30 bg-surface-2 p-sm">
                <div className="flex items-start justify-between gap-sm">
                  <div className="min-w-0">
                    <p className="flex items-center gap-xs text-body-sm font-semibold text-text-primary">
                      <Icon name={meta.icon} size={16} className="text-semantic-magic" />
                      {action.title}
                      <span className="rounded-full bg-surface-1 px-xs py-0.5 text-label-sm text-text-muted">
                        {STATUS_LABEL[action.status]}
                      </span>
                    </p>
                    <p className="mt-xs text-label-sm text-text-secondary">
                      {action.leaderName}
                      {action.allyName ? ` + ${action.allyName}` : ''}
                      {action.targetName ? ` → ${action.targetName}` : ''}
                      {action.readyBy.length ? ` · ${action.readyBy.length} listo${action.readyBy.length === 1 ? '' : 's'}` : ''}
                    </p>
                    {action.detail && <p className="mt-xs text-body-sm text-text-secondary">{action.detail}</p>}
                  </div>
                </div>
                {action.status === 'aprobada' && <p className="text-label-sm text-accent-gold">Aprobada por el DM · {Object.keys(action.done).length}/2 acciones</p>}
                {action.status === 'lista' && action.sessionId && <p className="text-label-sm">Pendiente del DM</p>}
                {canWrite && canReady && action.status !== 'aprobada' && (
                  <div className="mt-sm flex flex-wrap gap-xs">
                    {canReady && (
                      <button
                        type="button"
                        onClick={() => toggleReady(action)}
                        aria-pressed={Boolean(isReady)}
                        className={`min-h-11 rounded px-sm text-label-sm font-semibold ${
                          isReady
                            ? 'bg-semantic-hp/20 text-semantic-hp'
                            : 'bg-surface-1 text-accent-gold'
                        }`}
                      >
                        {isReady ? 'Listo ✓' : 'Marcar listo'}
                      </button>
                    )}
                    {!action.sessionId && action.status === 'lista' && <button
                      type="button"
                      onClick={() => changeStatus(action, 'resuelta')}
                      className="min-h-11 rounded bg-surface-1 px-sm text-label-sm text-semantic-hp"
                    >
                      Resolver
                    </button>}
                    <button
                      type="button"
                      onClick={() => changeStatus(action, 'cancelada')}
                      className="min-h-11 rounded bg-surface-1 px-sm text-label-sm text-text-secondary"
                    >
                      Cancelar
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {recent.length > 0 && (
        <details className="mt-sm text-label-sm text-text-secondary">
          <summary className="min-h-11 cursor-pointer py-xs">Historial cooperativo reciente ({recent.length})</summary>
          <ul className="flex flex-col gap-xs">
            {recent.map((action) => (
              <li key={action.id} className="rounded bg-surface-2 px-sm py-xs">
                {action.title} · {STATUS_LABEL[action.status]}
                {action.allyName ? ` · ${action.leaderName} + ${action.allyName}` : ` · ${action.leaderName}`}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
