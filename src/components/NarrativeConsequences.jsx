import { useState } from 'react';
import Icon from './Icon';
import {
  QUEST_STATUSES,
  RELATION_ATTITUDES,
  describeConsequenceEffects,
} from '../utils/narrativeConsequences';

const EMPTY_FORM = {
  decision: '',
  scene: '',
  npcId: '',
  attitude: '',
  relationshipNote: '',
  questId: '',
  questStatus: '',
  questNote: '',
  reward: '',
  publicText: '',
  offerReward: false,
};

const fieldClass = 'min-h-11 rounded bg-surface-2 border-subtle px-sm text-body-sm text-text-primary';

export default function NarrativeConsequences({ topics, onSubmit }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');
  const npcs = Array.isArray(topics?.npcs) ? topics.npcs : [];
  const quests = Array.isArray(topics?.quests) ? topics.quests : [];
  const npc = npcs.find(item => item.id === form.npcId);
  const quest = quests.find(item => item.id === form.questId);
  const sharedQuest = quest && topics.playerQuests?.some(item => item.id === quest.id);
  const consequences = Array.isArray(topics?.narrativeConsequences) ? topics.narrativeConsequences : [];
  const update = (patch) => setForm((current) => ({ ...current, ...patch }));

  function submit(event) {
    event.preventDefault();
    setError('');
    const result = onSubmit(form);
    if (result?.error) {
      setError(result.error);
      return;
    }
    setForm(EMPTY_FORM);
  }

  return (
    <section
      className="rounded-lg border border-accent-gold/35 bg-surface-1 p-md"
      aria-labelledby="narrative-consequences-title"
    >
      <div className="flex flex-wrap items-center justify-between gap-sm">
        <h3
          id="narrative-consequences-title"
          className="flex items-center gap-xs text-label-lg font-semibold text-accent-gold"
        >
          <Icon name="alt_route" size={18} /> Consecuencias narrativas
        </h3>
        <span className="text-label-sm text-text-muted">
          {consequences.length} {consequences.length === 1 ? 'registrada' : 'registradas'}
        </span>
      </div>
      <p className="mt-xs text-label-sm text-text-secondary">
        La decisión, la próxima pista y las notas son privadas del DM. Elige qué verá el grupo antes de guardar.
      </p>
      <form onSubmit={submit} className="mt-sm flex flex-col gap-sm">
        <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
          Decisión privada
          <textarea
            required
            rows={2}
            aria-label="Decisión de la consecuencia"
            value={form.decision}
            onChange={(event) => update({ decision: event.target.value })}
            placeholder="Ej. El grupo perdonó al capitán y le devolvió el mapa."
            className="min-h-20 resize-y rounded bg-surface-2 border-subtle px-sm py-xs text-body-sm text-text-primary"
          />
        </label>
        <div className="grid grid-cols-1 gap-sm sm:grid-cols-2">
          <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
            Escena futura afectada
            <input
              aria-label="Escena futura afectada"
              value={form.scene}
              onChange={(event) => update({ scene: event.target.value })}
              placeholder="Ej. La guardia abrirá la puerta del puerto."
              className={fieldClass}
            />
          </label>
          <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
            Recompensa o botín que cambia
            <input
              aria-label="Recompensa o botín afectado"
              value={form.reward}
              onChange={(event) => update({ reward: event.target.value, offerReward: false })}
              placeholder="Ej. 150 PO prometidos por el capitán."
              className={fieldClass}
            />
          </label>
          <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
            Relación con PNJ
            <select
              aria-label="PNJ de la relación"
              value={form.npcId}
              onChange={(event) => update({ npcId: event.target.value, attitude: '', relationshipNote: '' })}
              className={fieldClass}
            >
              <option value="">Sin cambio</option>
              {npcs.map((npc) => <option key={npc.id} value={npc.id}>{npc.name}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
            Nueva actitud
            <select
              aria-label="Nueva actitud de la relación"
              value={form.attitude}
              disabled={!form.npcId}
              onChange={(event) => update({ attitude: event.target.value })}
              className={`${fieldClass} disabled:opacity-50`}
            >
              <option value="">Conservar{npc ? ' · ' + (npc.attitude || 'Neutral') : ''}</option>
              {RELATION_ATTITUDES.map((attitude) => (
                <option key={attitude} value={attitude}>{attitude}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-xs text-label-sm text-text-secondary sm:col-span-2">
            Detalle de la relación (opcional)
            <input
              aria-label="Detalle de la relación"
              value={form.relationshipNote}
              disabled={!form.npcId}
              onChange={(event) => update({ relationshipNote: event.target.value })}
              placeholder="Ej. Ofrece refugio en la guardia."
              className={`${fieldClass} disabled:opacity-50`}
            />
          </label>
          <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
            Misión afectada
            <select
              aria-label="Misión afectada"
              value={form.questId}
              onChange={(event) => update({ questId: event.target.value, questStatus: '', questNote: '' })}
              className={fieldClass}
            >
              <option value="">Sin cambio</option>
              {quests.map((quest) => <option key={quest.id} value={quest.id}>{quest.title}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
            Nuevo estado de la misión
            <select
              aria-label="Nuevo estado de la misión"
              value={form.questStatus}
              disabled={!form.questId}
              onChange={(event) => update({ questStatus: event.target.value })}
              className={`${fieldClass} disabled:opacity-50`}
            >
              <option value="">Conservar{quest ? ' · ' + (quest.status || 'Activa') : ''}</option>
              {QUEST_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-xs text-label-sm text-text-secondary sm:col-span-2">
            Nota privada de la misión (opcional)
            <input
              aria-label="Nota de la misión"
              value={form.questNote}
              disabled={!form.questId}
              onChange={(event) => update({ questNote: event.target.value })}
              placeholder="Ej. El capitán reveló la ruta secreta."
              className={`${fieldClass} disabled:opacity-50`}
            />
          </label>
        </div>
        <fieldset className="grid min-w-0 gap-sm rounded-lg border-subtle p-sm text-label-sm text-text-secondary">
          <legend className="px-xs font-semibold text-accent-gold">Visible para la mesa</legend>
          {quest && <p>{sharedQuest
            ? 'El grupo verá los cambios de estado de esta misión compartida.'
            : 'La misión es privada y seguirá oculta.'}</p>}
          <label className="grid gap-xs">
            Resumen público para la crónica y los diarios (opcional)
            <textarea className={fieldClass} rows={2} value={form.publicText}
              onChange={event => update({ publicText: event.target.value })}
              placeholder="Déjalo vacío para guardar la decisión solo para ti." />
          </label>
          {!!form.reward.trim() && <label className="flex min-h-11 items-center gap-sm">
            <input type="checkbox" checked={form.offerReward} onChange={event => update({ offerReward: event.target.checked })} />
            Ofrecer esta recompensa al grupo ahora
          </label>}
        </fieldset>
        {error && <p role="alert" className="text-label-sm text-semantic-danger">{error}</p>}
        <button
          type="submit"
          className="min-h-11 self-start rounded bg-accent-gold px-md text-label-sm font-semibold text-on-accent-gold"
        >
          Registrar y aplicar consecuencia
        </button>
      </form>
      {consequences.length > 0 ? (
        <ul className="mt-sm flex flex-col gap-xs">
          {consequences.slice(0, 8).map((consequence) => {
            const effects = describeConsequenceEffects(consequence);
            return (
              <li key={consequence.id} className="rounded bg-surface-2 p-sm text-body-sm">
                <p className="font-semibold text-text-primary">{consequence.decision}</p>
                {effects.length > 0 && (
                  <ul className="mt-xs flex flex-col gap-1 text-label-sm text-text-secondary">
                    {effects.map((effect, index) => <li key={index}>• {effect}</li>)}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-sm text-label-sm text-text-muted">
          Aún no hay consecuencias registradas. Las decisiones sin efecto quedan en la crónica de la party.
        </p>
      )}
    </section>
  );
}
