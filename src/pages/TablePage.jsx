import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon';
import { useGame } from '../context/GameContext';
import { hpBarClass, hpPct, hpTextClass } from '../utils/character';
import {
  countPlayerPollVotes,
  normalizePlayerPoll,
  recordPlayerVote,
} from '../utils/sessionBoard';

const CONDITION_LIMIT = 3;

const readSelectedCharacterId = (campaignId) => {
  try {
    return localStorage.getItem(`dd5e-table-character-${campaignId}`) || '';
  } catch {
    return '';
  }
};

const readLocalJson = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback;
  } catch {
    return fallback;
  }
};

const updateSharedValue = (updateCampaignState, key, updater, fallback) =>
  updateCampaignState((current) => ({
    [key]: typeof updater === 'function'
      ? updater(current[key] ?? fallback)
      : updater,
  }));

export default function TablePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const previewMode = searchParams.get('preview') === 'dm';
  const {
    characters,
    activeCampaign,
    campaignState,
    updateCampaignState,
    isCloudSync,
    syncStatus,
    onlineCount,
    rollHistory,
    clearRollHistory,
  } = useGame();
  const campaignId = activeCampaign?.id || 'baldur';
  const [selectedCharacters, setSelectedCharacters] = useState(() => ({
    [campaignId]: readSelectedCharacterId(campaignId),
  }));
  const selectedCharacterId = selectedCharacters[campaignId] || readSelectedCharacterId(campaignId);
  const [journalDraft, setJournalDraft] = useState('');
  const [journalTag, setJournalTag] = useState('Pista');

  const presentCharacters = useMemo(
    () => characters.filter(
      (character) => campaignState.playerInfo?.attendance?.[character.id] !== false,
    ),
    [campaignState.playerInfo?.attendance, characters],
  );
  const selectedCharacter = presentCharacters.find(
    (character) => character.id === selectedCharacterId,
  ) || presentCharacters[0] || null;
  const recap = campaignState.playerInfo?.playerRecap || {};
  const board = campaignState.playerInfo?.playerBoard || {};
  const liveTable = campaignState.liveTable;
  const liveTurns = Array.isArray(liveTable?.turns)
    ? liveTable.turns
      .filter((turn) => turn && typeof turn.id === 'string')
      .map((turn, index) => {
        const kind = turn.kind === 'hero' ? 'hero' : 'enemy';
        const initiative = liveTable.showInitiative === false || turn.initiative === null
          ? null
          : Number.isFinite(Number(turn.initiative)) ? Number(turn.initiative) : null;
        return {
          id: turn.id,
          kind,
          characterId: kind === 'hero' && typeof turn.characterId === 'string' ? turn.characterId : null,
          name: kind === 'hero' && typeof turn.name === 'string' ? turn.name : `Enemigo ${index + 1}`,
          initiative,
          active: Boolean(turn.active),
        };
      })
    : [];
  const activeLiveTurn = liveTurns.find((turn) => turn.active) || liveTurns[0];
  const activeName = activeLiveTurn?.kind === 'enemy' ? 'Enemigo' : activeLiveTurn?.name || 'Héroe';
  const poll = normalizePlayerPoll(campaignState.playerPoll);
  const pollCounts = countPlayerPollVotes(poll);
  const rawPartyLoot = campaignState.sharedPartyLoot;
  const partyLoot = rawPartyLoot && typeof rawPartyLoot === 'object' && !Array.isArray(rawPartyLoot)
    ? {
      po: 0,
      pp: 0,
      pc: 0,
      ...rawPartyLoot,
      items: Array.isArray(rawPartyLoot.items)
        ? rawPartyLoot.items.filter((item) => typeof item === 'string')
        : [],
    }
    : { po: 0, pp: 0, pc: 0, items: [] };
  const journal = Array.isArray(campaignState.sharedJournal)
    ? campaignState.sharedJournal.filter((entry) => entry && typeof entry.text === 'string')
    : [];
  const sharedNotes = typeof campaignState.sharedNotes === 'string' ? campaignState.sharedNotes : '';
  const showHealth = liveTable?.showHealth !== false;
  const showConditions = liveTable?.showConditions !== false;
  const syncLabel = !isCloudSync || !activeCampaign?.isRemote
    ? 'Solo este dispositivo'
    : syncStatus === 'synced'
      ? `${onlineCount} en línea`
      : syncStatus === 'error'
        ? 'Error de sincronización'
        : 'Conectando...';

  useEffect(() => {
    if (isCloudSync && syncStatus === 'syncing') return;
    const legacy = {};
    if (campaignState.sharedPartyLoot === undefined) {
      legacy.sharedPartyLoot = readLocalJson(`dd5e-party-loot-${campaignId}`, { po: 0, pp: 0, pc: 0, items: [] });
    }
    if (campaignState.sharedJournal === undefined) {
      const entries = readLocalJson(`dd5e-journal-${campaignId}`, []);
      legacy.sharedJournal = Array.isArray(entries) ? entries : [];
    }
    if (campaignState.sharedNotes === undefined) {
      try {
        legacy.sharedNotes = localStorage.getItem(`dd5e-campaign-notes-v1-${campaignId}`) ||
          (campaignId === 'baldur' ? localStorage.getItem('dd5e-campaign-notes-v1') : '') ||
          '';
      } catch {
        legacy.sharedNotes = '';
      }
    }
    if (Object.keys(legacy).length) updateCampaignState(legacy);
  }, [
    campaignId,
    campaignState.sharedJournal,
    campaignState.sharedNotes,
    campaignState.sharedPartyLoot,
    isCloudSync,
    syncStatus,
    updateCampaignState,
  ]);

  const selectCharacter = (id) => {
    if (previewMode) return;
    setSelectedCharacters((current) => ({ ...current, [campaignId]: id }));
    try {
      localStorage.setItem(`dd5e-table-character-${campaignId}`, id);
    } catch {
      /* storage unavailable */
    }
  };

  const saveJournalEntry = (event) => {
    event.preventDefault();
    if (previewMode) return;
    const text = journalDraft.trim();
    if (!text) return;
    updateSharedValue(
      updateCampaignState,
      'sharedJournal',
      (entries) => [{
        id: crypto.randomUUID(),
        session: recap.sessionTitle || 'Actual',
        tag: journalTag,
        text,
        author: selectedCharacter?.name || 'Party',
        createdAt: new Date().toISOString(),
      }, ...(Array.isArray(entries) ? entries : [])],
      [],
    );
    setJournalDraft('');
  };

  const vote = (optionId) => {
    if (previewMode || !selectedCharacter || !poll) return;
    updateCampaignState((current) => ({
      playerPoll: recordPlayerVote(current.playerPoll, selectedCharacter.id, optionId),
    }));
  };

  const updateSharedNotes = (notes) =>
    !previewMode && updateCampaignState({ sharedNotes: notes });

  const objectiveLines = Array.isArray(board.objectives) ? board.objectives : [];
  const clueLines = Array.isArray(board.clues) ? board.clues : [];
  const activeCharacterTurn =
    activeLiveTurn?.kind === 'hero' && activeLiveTurn.characterId === selectedCharacter?.id;

  return (
    <div className="min-h-screen bg-canvas text-text-primary antialiased">
      <header className="sticky top-0 z-30 glass-panel border-b border-outline/40">
        <div className="mx-auto flex max-w-[1000px] items-center justify-between gap-sm px-md py-sm sm:px-lg">
          <div className="min-w-0">
            <p className="text-label-sm text-text-muted">Mesa compartida</p>
            <h1 className="epic-heading truncate text-title-lg text-accent-gold">
              {activeCampaign?.name || 'Campaña'}
            </h1>
            <p className="text-label-sm text-text-muted sm:hidden">{syncLabel}</p>
          </div>
          <div className="flex shrink-0 items-center gap-xs">
            <span className={`hidden rounded-full px-sm py-xs text-label-sm sm:inline ${
              isCloudSync && syncStatus === 'synced'
                ? 'bg-semantic-hp/15 text-semantic-hp'
                : syncStatus === 'error'
                  ? 'bg-semantic-danger/15 text-semantic-danger'
                  : 'bg-surface-2 text-text-secondary'
            }`}>
              {syncLabel}
            </span>
            {previewMode ? (
              <button
                type="button"
                onClick={() => navigate('/dm')}
                className="inline-flex min-h-11 items-center gap-xs rounded bg-semantic-magic/15 px-sm text-label-sm text-semantic-magic"
              >
                <Icon name="arrow_back" size={16} />
                Volver al DM
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/')}
                aria-label="Volver al grupo"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded bg-surface-2 border-subtle text-text-secondary"
              >
                <Icon name="groups" size={18} />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-[1000px] flex-col gap-md px-md py-md pb-24 sm:px-lg sm:py-lg">
        {previewMode && (
          <aside className="rounded-lg border border-semantic-magic/40 bg-semantic-magic/10 p-md">
            <p className="flex items-center gap-xs text-label-lg font-semibold text-semantic-magic">
              <Icon name="visibility" size={18} />
              Vista previa de jugador
            </p>
            <p className="mt-xs text-body-sm text-text-secondary">
              Esta pantalla solo usa información compartida con la party. Las votaciones, el diario y las notas están en modo de solo lectura.
            </p>
          </aside>
        )}
        {selectedCharacter && (
          <label className="flex flex-col gap-xs rounded-lg border-subtle bg-surface-1 p-md text-label-sm text-text-secondary">
            <span className="font-semibold text-text-primary">Tu personaje en esta mesa</span>
            <select
              value={selectedCharacter.id}
              onChange={(event) => selectCharacter(event.target.value)}
              disabled={previewMode}
              className="min-h-11 rounded bg-surface-2 px-sm text-body-sm text-text-primary"
            >
              {presentCharacters.map((character) => (
                <option key={character.id} value={character.id}>{character.name}</option>
              ))}
            </select>
          </label>
        )}

        {activeLiveTurn ? (
          <section
            aria-live="polite"
            aria-labelledby="live-table-title"
            className={`rounded-lg border p-md ${
              activeCharacterTurn
                ? 'border-accent-gold bg-accent-gold/10'
                : 'border-semantic-magic/40 bg-surface-1'
            }`}
          >
            <div className="flex items-start justify-between gap-sm">
              <div>
                <p className="text-label-sm font-semibold uppercase tracking-wide text-semantic-magic">
                  Combate en curso · Ronda {liveTable.round}
                </p>
                <h2 id="live-table-title" className="mt-xs epic-heading text-title-lg text-text-primary">
                  {activeCharacterTurn
                    ? '¡Es tu turno!'
                    : activeLiveTurn.kind === 'enemy'
                      ? 'Turno del enemigo'
                      : `Actúa ${activeName}`}
                </h2>
                <p className="mt-xs text-body-sm text-text-secondary">
                  {activeCharacterTurn
                    ? 'Cuenta qué quieres intentar. La ficha de tu personaje está a un toque.'
                    : `Ahora: ${activeName}`}
                </p>
              </div>
              <Icon name="swords" size={22} className="text-accent-gold" />
            </div>
            <div className="mt-md grid grid-cols-1 gap-xs sm:grid-cols-3">
              {liveTurns.map((turn, index) => (
                <div
                  key={turn.id}
                  className={`rounded p-sm ${
                    index === 0 ? 'bg-accent-gold/15 border border-accent-gold/30' : 'bg-surface-2'
                  }`}
                >
                  <p className="text-label-sm text-text-muted">
                    {index === 0 ? 'Ahora' : index === 1 ? 'Siguiente' : 'Después'}
                  </p>
                  <p className="truncate text-body-sm font-semibold text-text-primary">{turn.name}</p>
                  {turn.initiative !== null && (
                    <p className="text-label-sm text-text-secondary">Iniciativa {turn.initiative}</p>
                  )}
                </div>
              ))}
            </div>
            {activeCharacterTurn && !previewMode && (
              <button
                type="button"
                onClick={() => navigate(`/hoja/${selectedCharacter.id}`)}
                className="mt-md min-h-11 w-full rounded bg-accent-gold px-md text-label-lg font-semibold text-on-accent-gold"
              >
                Abrir mi ficha
              </button>
            )}
          </section>
        ) : (
          <section className="rounded-lg border-subtle bg-surface-1 p-md">
            <h2 className="epic-heading text-title-md text-text-primary">La aventura sigue fuera de combate</h2>
            <p className="mt-xs text-body-sm text-text-secondary">
              Cuando el DM inicie el combate, aquí aparecerán la ronda y el orden de turnos.
            </p>
          </section>
        )}

        {poll && (
          <section className="rounded-lg border border-semantic-magic/40 bg-surface-1 p-md">
            <p className="text-label-sm font-semibold uppercase tracking-wide text-semantic-magic">Decisión del grupo</p>
            <h2 className="mt-xs epic-heading text-title-md text-text-primary">{poll.question}</h2>
            {!selectedCharacter && (
              <p className="mt-sm text-body-sm text-text-secondary">Selecciona un personaje para votar.</p>
            )}
            <div className="mt-sm flex flex-col gap-xs">
              {poll.options.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  disabled={!selectedCharacter || previewMode}
                  onClick={() => vote(option.id)}
                  aria-pressed={poll.votes[selectedCharacter?.id] === option.id}
                  className={`flex min-h-11 items-center justify-between gap-sm rounded border px-sm text-left text-body-sm ${
                    poll.votes[selectedCharacter?.id] === option.id
                      ? 'border-accent-gold bg-accent-gold/10 text-accent-gold'
                      : 'border-outline/30 bg-surface-2 text-text-primary'
                  } disabled:opacity-50`}
                >
                  <span>{option.label}</span>
                  <span className="text-label-sm text-text-muted">{pollCounts[option.id] || 0}</span>
                </button>
              ))}
            </div>
            {selectedCharacter && (
              <p className="mt-xs text-label-sm text-text-muted">
                Puedes cambiar tu voto. Tu elección se guarda como {selectedCharacter.name}.
              </p>
            )}
          </section>
        )}

        {rollHistory.length > 0 && (
          <details className="group rounded-lg border-subtle bg-surface-1 p-md">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-sm">
              <span className="flex items-center gap-xs">
                <Icon name="casino" size={18} className="text-accent-gold" />
                <span className="epic-heading text-title-md text-text-primary">Historial de tiradas</span>
                <span className="text-label-sm text-text-muted">{rollHistory.length}</span>
              </span>
              <Icon name="expand_more" size={18} className="text-text-secondary transition-transform group-open:rotate-180" />
            </summary>
            <p className="mt-xs text-label-sm text-text-muted">
              Guardado solo en este dispositivo; muestra las tiradas recibidas durante esta campaña.
            </p>
            <ol className="mt-sm flex max-h-80 flex-col gap-xs overflow-y-auto">
              {rollHistory.slice(0, 12).map((roll) => (
                <li key={roll.id} className="flex items-center justify-between gap-sm rounded bg-surface-2 px-sm py-xs">
                  <div className="min-w-0">
                    <p className="truncate text-body-sm text-text-primary">
                      <span className="font-semibold">{roll.player}</span> · {roll.label}
                    </p>
                    <p className="text-label-sm text-text-muted">{roll.detail}</p>
                  </div>
                  <span className="shrink-0 rounded bg-surface-1 px-sm py-xs text-label-lg font-bold text-accent-gold tabular-data">
                    {roll.total}
                  </span>
                </li>
              ))}
            </ol>
            {!previewMode && (
              <button
                type="button"
                onClick={clearRollHistory}
                className="mt-sm min-h-11 rounded px-sm text-label-sm text-text-secondary hover:text-semantic-danger"
              >
                Limpiar historial de este dispositivo
              </button>
            )}
          </details>
        )}

        {recap.summary && (
          <section className="rounded-lg border border-semantic-magic/35 bg-surface-1 p-md">
            <div className="mb-sm flex items-center gap-xs">
              <Icon name="history_edu" size={18} className="text-semantic-magic" />
              <h2 className="epic-heading text-title-md text-semantic-magic">Última sesión</h2>
            </div>
            <p className="whitespace-pre-wrap text-body-sm text-text-primary">{recap.summary}</p>
            {recap.rewards && (
              <p className="mt-sm text-label-sm text-accent-gold">Recompensas: {recap.rewards}</p>
            )}
          </section>
        )}

        {(recap.objective || recap.nextLead || recap.knownNames) && (
          <section className="grid grid-cols-1 gap-xs sm:grid-cols-2" aria-label="Objetivo y pistas">
            {[
              ['Objetivo actual', recap.objective],
              ['Siguiente pista', recap.nextLead],
              ['Personas y lugares', recap.knownNames],
            ].filter(([, value]) => value).map(([label, value]) => (
              <article key={label} className="rounded-lg border-subtle bg-surface-1 p-md">
                <h2 className="text-label-lg font-semibold text-accent-gold">{label}</h2>
                <p className="mt-xs whitespace-pre-wrap text-body-sm text-text-secondary">{value}</p>
              </article>
            ))}
          </section>
        )}

        {(objectiveLines.length > 0 || clueLines.length > 0) && (
          <section className="rounded-lg border-subtle bg-surface-1 p-md">
            <h2 className="epic-heading text-title-md text-accent-gold">Misiones y pistas del grupo</h2>
            <div className="mt-sm grid grid-cols-1 gap-md sm:grid-cols-2">
              {objectiveLines.length > 0 && (
                <div>
                  <h3 className="text-label-lg font-semibold text-text-primary">Objetivos</h3>
                  <ul className="mt-xs flex flex-col gap-xs">
                    {objectiveLines.map((item, index) => (
                      <li key={`${item}-${index}`} className="rounded bg-surface-2 px-sm py-xs text-body-sm text-text-secondary">
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {clueLines.length > 0 && (
                <div>
                  <h3 className="text-label-lg font-semibold text-text-primary">Pistas conocidas</h3>
                  <ul className="mt-xs flex flex-col gap-xs">
                    {clueLines.map((item, index) => (
                      <li key={`${item}-${index}`} className="rounded bg-surface-2 px-sm py-xs text-body-sm text-text-secondary">
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </section>
        )}

        {(board.sceneTitle || board.sceneText) && (
          <section className="rounded-lg border border-accent-gold/35 bg-accent-gold/5 p-md">
            <p className="text-label-sm font-semibold uppercase tracking-wide text-accent-gold">Escena compartida</p>
            {board.sceneTitle && <h2 className="mt-xs epic-heading text-title-md text-text-primary">{board.sceneTitle}</h2>}
            {board.sceneText && <p className="mt-xs whitespace-pre-wrap text-body-sm text-text-secondary">{board.sceneText}</p>}
          </section>
        )}

        <details className="group rounded-lg border-subtle bg-surface-1 p-md">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-sm">
            <span className="flex items-center gap-xs">
              <Icon name="favorite" size={18} className="text-semantic-hp" />
              <span className="epic-heading text-title-md text-text-primary">Estado del grupo</span>
              <span className="text-label-sm text-text-muted">{presentCharacters.length}</span>
            </span>
            <Icon name="expand_more" size={18} className="text-text-secondary transition-transform group-open:rotate-180" />
          </summary>
          <div className="mt-sm grid grid-cols-1 gap-xs sm:grid-cols-2">
            {presentCharacters.map((character) => (
              <article key={character.id} className="rounded bg-surface-2 p-sm">
                <div className="flex items-center justify-between gap-sm">
                  <h3 className="truncate text-body-sm font-semibold text-text-primary">{character.name}</h3>
                  {showHealth && (
                    <span className={`shrink-0 text-label-sm font-semibold ${hpTextClass(character)}`}>
                      {character.hp.current}/{character.hp.max} PG
                    </span>
                  )}
                </div>
                {showHealth && (
                  <div className="mt-xs h-1.5 overflow-hidden rounded-full bg-surface-1">
                    <div className={`h-full rounded-full ${hpBarClass(character)}`} style={{ width: `${hpPct(character)}%` }} />
                  </div>
                )}
                {showConditions && Array.isArray(character.conditions) && character.conditions.length > 0 && (
                  <div className="mt-xs flex flex-wrap gap-xs">
                    {character.conditions.slice(0, CONDITION_LIMIT).map((condition) => (
                      <span key={condition} className="rounded-full bg-semantic-warning/15 px-xs py-0.5 text-label-sm text-semantic-warning">
                        {condition}
                      </span>
                    ))}
                    {character.conditions.length > CONDITION_LIMIT && (
                      <span className="text-label-sm text-text-muted">+{character.conditions.length - CONDITION_LIMIT}</span>
                    )}
                  </div>
                )}
              </article>
            ))}
            {presentCharacters.length === 0 && (
              <p className="text-body-sm text-text-secondary">El DM todavía no ha marcado quién participa hoy.</p>
            )}
          </div>
        </details>

        <details className="group rounded-lg border-subtle bg-surface-1 p-md">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-sm">
            <span className="flex items-center gap-xs">
              <Icon name="savings" size={18} className="text-accent-gold" />
              <span className="epic-heading text-title-md text-text-primary">Botín compartido</span>
            </span>
            <Icon name="expand_more" size={18} className="text-text-secondary transition-transform group-open:rotate-180" />
          </summary>
          <div className="mt-sm flex flex-wrap gap-xs">
            {[
              ['PO', partyLoot.po],
              ['PP', partyLoot.pp],
              ['PC', partyLoot.pc],
            ].map(([label, amount]) => (
              <span key={label} className="rounded bg-surface-2 px-sm py-xs text-body-sm text-text-primary">
                {amount || 0} {label}
              </span>
            ))}
            {(partyLoot.items || []).map((item, index) => (
              <span key={`${item}-${index}`} className="rounded bg-surface-2 px-sm py-xs text-body-sm text-text-secondary">{item}</span>
            ))}
          </div>
        </details>

        <details className="group rounded-lg border-subtle bg-surface-1 p-md">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-sm">
            <span className="flex items-center gap-xs">
              <Icon name="menu_book" size={18} className="text-accent-gold" />
              <span className="epic-heading text-title-md text-text-primary">Diario del grupo</span>
              <span className="text-label-sm text-text-muted">{journal.length}</span>
            </span>
            <Icon name="expand_more" size={18} className="text-text-secondary transition-transform group-open:rotate-180" />
          </summary>
          {!previewMode && <form onSubmit={saveJournalEntry} className="mt-sm flex flex-col gap-xs">
            <div className="grid grid-cols-1 gap-xs sm:grid-cols-[1fr_auto]">
              <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
                Tipo de nota
                <select
                  value={journalTag}
                  onChange={(event) => setJournalTag(event.target.value)}
                  className="min-h-11 rounded bg-surface-2 px-sm text-body-sm text-text-primary"
                >
                  {['Misión', 'PNJ', 'Lugar', 'Pista'].map((tag) => <option key={tag}>{tag}</option>)}
                </select>
              </label>
              {selectedCharacter && (
                <p className="self-end pb-sm text-label-sm text-text-muted">Como {selectedCharacter.name}</p>
              )}
            </div>
            <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
              Nota para la party
              <textarea
                rows={2}
                value={journalDraft}
                onChange={(event) => setJournalDraft(event.target.value)}
                placeholder="Una pista, un nombre o una decisión..."
                className="resize-y rounded bg-surface-2 px-sm py-xs text-body-sm text-text-primary"
              />
            </label>
            <button type="submit" disabled={!journalDraft.trim()} className="min-h-11 w-full rounded bg-accent-gold px-md text-label-sm font-semibold text-on-accent-gold disabled:opacity-50">
              Añadir al diario compartido
            </button>
          </form>}
          {previewMode && <p className="mt-sm text-label-sm text-text-muted">El diario está en modo de solo lectura durante la vista previa.</p>}
          <div className="mt-sm flex max-h-80 flex-col gap-xs overflow-y-auto">
            {journal.slice(0, 20).map((entry) => (
              <article key={entry.id} className="rounded bg-surface-2 p-sm">
                <p className="text-label-sm text-accent-gold">
                  {entry.author || 'Party'} · {entry.session || 'Campaña'} · {entry.tag || 'Nota'}
                </p>
                <p className="mt-xs whitespace-pre-wrap text-body-sm text-text-primary">{entry.text}</p>
              </article>
            ))}
            {journal.length === 0 && <p className="text-body-sm text-text-muted">Las notas que añadan los jugadores aparecerán aquí.</p>}
          </div>
        </details>

        <details className="group rounded-lg border-subtle bg-surface-1 p-md">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-sm">
            <span className="flex items-center gap-xs">
              <Icon name="edit_note" size={18} className="text-accent-gold" />
              <span className="epic-heading text-title-md text-text-primary">Notas compartidas</span>
            </span>
            <Icon name="expand_more" size={18} className="text-text-secondary transition-transform group-open:rotate-180" />
          </summary>
          <label className="mt-sm flex flex-col gap-xs text-label-sm text-text-secondary">
            Visibles para toda la party
            <textarea
              rows={3}
              value={sharedNotes}
              onChange={(event) => updateSharedNotes(event.target.value)}
              disabled={previewMode}
              placeholder="Anota un plan o un detalle que todos deban recordar..."
              className="resize-y rounded bg-surface-2 px-sm py-xs text-body-sm text-text-primary"
            />
          </label>
        </details>
      </main>
    </div>
  );
}
