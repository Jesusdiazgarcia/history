import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from '../components/Icon';
import ConfirmDialog from '../components/ConfirmDialog';
import BeginnerModeToggle from '../components/BeginnerModeToggle';
import BeginnerTip from '../components/BeginnerTip';
import { useGame } from '../context/GameContext';
import {
  hpTextClass,
  hpPct,
  mod,
  signed,
  formatCharacterSummary,
  passivePerception,
  passiveInvestigation,
  passiveInsight,
  effectiveSpeedMeters,
  skillTotal,
  saveTotal,
  getCharExp,
} from '../utils/character';
import { SKILLS } from '../data/dndData';
import { normalizeCharacter, encodeCharacterCode, decodeCharacterCode } from '../utils/importCharacter';
import { separateCampaignData } from '../utils/campaignState';
import campaignBanner from '../assets/art/campaign-banner.jpg';

const NOTES_KEY = 'dd5e-campaign-notes-v1';
const EMPTY_PARTY_LOOT = { po: 0, pp: 0, pc: 0, items: [] };

const readLocalValue = (key, fallback) => {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || 'null');
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
};

const normalizePartyLoot = (value) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return EMPTY_PARTY_LOOT;
  return {
    ...EMPTY_PARTY_LOOT,
    ...value,
    items: Array.isArray(value.items) ? value.items.filter((item) => typeof item === 'string') : [],
  };
};

export default function RosterPage() {
  const {
    characters,
    addCharacter,
    updateCharacter,
    removeCharacter,
    replaceCharacters,
    restParty,
    toast,
    soundEnabled,
    toggleSound,
    campaigns,
    activeCampaign,
    switchCampaign,
    createCampaign,
    joinCampaignByCode,
    onlineCount,
    isCloudSync,
    syncStatus,
    beginnerMode,
    campaignState,
    updateCampaignState,
    privateCampaignState,
    updatePrivateCampaignState,
  } = useGame();
  const navigate = useNavigate();
  const [filter, setFilter] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);
  const [pendingImport, setPendingImport] = useState(null);
  const [creatingCampaign, setCreatingCampaign] = useState(false);
  const [newCampaignName, setNewCampaignName] = useState('');
  const [groupCheck, setGroupCheck] = useState({ kind: 'sigilo', dc: 12, results: null });
  const [lootItemText, setLootItemText] = useState('');
  const [journalFilter, setJournalFilter] = useState('Todos');
  const [journalForm, setJournalForm] = useState({ session: '#15', tag: 'Misión', text: '' });
  const campaignId = activeCampaign?.id || 'baldur';
  const lootKey = `dd5e-party-loot-${campaignId}`;
  const journalKey = `dd5e-journal-${campaignId}`;
  const notesKey = `${NOTES_KEY}-${campaignId}`;
  const localFallback = useMemo(() => ({
    partyLoot: normalizePartyLoot(readLocalValue(lootKey, EMPTY_PARTY_LOOT)),
    journalEntries: (() => {
      const entries = readLocalValue(journalKey, []);
      return Array.isArray(entries) ? entries : [];
    })(),
    campaignNotes: (() => {
      try {
        return localStorage.getItem(notesKey) ||
          (campaignId === 'baldur' ? localStorage.getItem(NOTES_KEY) : '') ||
          '';
      } catch {
        return '';
      }
    })(),
  }), [campaignId, lootKey, journalKey, notesKey]);
  const partyLoot = normalizePartyLoot(campaignState.sharedPartyLoot ?? localFallback.partyLoot);
  const journalEntries = Array.isArray(campaignState.sharedJournal)
    ? campaignState.sharedJournal
    : localFallback.journalEntries;
  const campaignNotes = typeof campaignState.sharedNotes === 'string'
    ? campaignState.sharedNotes
    : localFallback.campaignNotes;
  const setPartyLoot = (updater) => updateCampaignState((current) => ({
    sharedPartyLoot: typeof updater === 'function'
      ? updater(normalizePartyLoot(current.sharedPartyLoot ?? localFallback.partyLoot))
      : updater,
  }));
  const setJournalEntries = (updater) => updateCampaignState((current) => ({
    sharedJournal: typeof updater === 'function'
      ? updater(Array.isArray(current.sharedJournal) ? current.sharedJournal : localFallback.journalEntries)
      : updater,
  }));
  const setCampaignNotes = (notes) => updateCampaignState({ sharedNotes: notes });
  const importRef = useRef(null);
  const searchRef = useRef(null);

  useEffect(() => {
    if (isCloudSync && syncStatus === 'syncing') return;
    const legacy = {};
    if (campaignState.sharedPartyLoot === undefined) legacy.sharedPartyLoot = localFallback.partyLoot;
    if (campaignState.sharedJournal === undefined) legacy.sharedJournal = localFallback.journalEntries;
    if (campaignState.sharedNotes === undefined) legacy.sharedNotes = localFallback.campaignNotes;
    if (Object.keys(legacy).length) updateCampaignState(legacy);
  }, [
    campaignState.sharedJournal,
    campaignState.sharedNotes,
    campaignState.sharedPartyLoot,
    isCloudSync,
    localFallback,
    syncStatus,
    updateCampaignState,
  ]);

  useEffect(() => {
    try {
      localStorage.setItem(notesKey, campaignNotes);
      localStorage.setItem(lootKey, JSON.stringify(partyLoot));
      localStorage.setItem(journalKey, JSON.stringify(journalEntries));
    } catch {
      /* storage unavailable */
    }
  }, [campaignNotes, journalEntries, journalKey, lootKey, notesKey, partyLoot]);

  useEffect(() => {
    const onKey = (e) => {
      if (
        e.key === '/' &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)
      ) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const exportCharacters = () => {
    const blob = new Blob([JSON.stringify(characters, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `cronicas-obsidiana-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast(`${characters.length} fichas exportadas`, 'gold');
  };

  const exportFullCampaign = () => {
    const payload = {
      format: 'obsidiana-campaign-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      campaign: activeCampaign?.name || 'Campaña',
      characters,
      partyLoot,
      journalEntries,
      campaignNotes,
      playerInfo: campaignState.playerInfo || null,
      dmTopics: privateCampaignState.dmTopics || null,
      dmTools: privateCampaignState.dmTools || null,
      playerPoll: campaignState.playerPoll || null,
      liveTable: campaignState.liveTable || null,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `campana-${(activeCampaign?.id || 'baldur')}-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast('Respaldo completo de campaña exportado', 'heal');
  };

  const importCharacters = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!Array.isArray(parsed)) {
          if (parsed && typeof parsed === 'object' && Array.isArray(parsed.characters)) {
            const normalized = parsed.characters.map(normalizeCharacter);
            replaceCharacters(normalized);
            if (parsed.partyLoot) setPartyLoot(parsed.partyLoot);
            if (Array.isArray(parsed.journalEntries)) setJournalEntries(parsed.journalEntries);
            if (typeof parsed.campaignNotes === 'string') setCampaignNotes(parsed.campaignNotes);
            const importedData = separateCampaignData({
              dmTopics: parsed.dmTopics,
              dmTools: parsed.dmTools,
              playerInfo: parsed.playerInfo,
            }, parsed.privateState);
            if (Object.keys(importedData.shared).length) {
              updateCampaignState(importedData.shared);
            }
            if (Object.keys(importedData.privateState).length) {
              updatePrivateCampaignState(importedData.privateState);
            }
            const importedState = {};
            if (Object.prototype.hasOwnProperty.call(parsed, 'playerPoll')) importedState.playerPoll = parsed.playerPoll;
            if (Object.prototype.hasOwnProperty.call(parsed, 'liveTable')) importedState.liveTable = parsed.liveTable;
            if (Object.keys(importedState).length) updateCampaignState(importedState);
            toast(`Campaña restaurada (${normalized.length} fichas)`, 'heal');
            return;
          }
          if (parsed && typeof parsed === 'object') {
            const single = normalizeCharacter(parsed);
            const exists = characters.some((c) => c.id === single.id);
            if (exists) updateCharacter(single.id, () => single);
            else addCharacter(single);
            toast(`Ficha importada: ${single.name}`, 'heal');
            return;
          }
          throw new Error('El archivo debe contener una ficha o lista de fichas');
        }
        const normalized = parsed.map(normalizeCharacter);
        const ids = new Set(normalized.map((c) => c.id));
        if (ids.size !== normalized.length) {
          throw new Error('Hay fichas con el mismo "id"');
        }
        setPendingImport(normalized);
      } catch (error) {
        toast(
          error instanceof SyntaxError
            ? 'El archivo no es un JSON válido'
            : error.message || 'No se pudo leer el archivo',
          'danger',
        );
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const confirmImport = () => {
    if (!pendingImport) return;
    replaceCharacters(pendingImport);
    toast(
      pendingImport.length === 1
        ? 'Se importó 1 ficha'
        : `Se importaron ${pendingImport.length} fichas`,
      'heal',
    );
    setPendingImport(null);
  };

  const heroes = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return characters;
    return characters.filter(
      (c) => c.name.toLowerCase().includes(q) || c.classLine.toLowerCase().includes(q),
    );
  }, [characters, filter]);
  const playerRecap = campaignState.playerInfo?.playerRecap || {};

  const avgLevel = characters.length
    ? Math.round(characters.reduce((sum, c) => sum + c.level, 0) / characters.length)
    : 1;

  const exportSingleCharacter = (hero) => {
    const blob = new Blob([JSON.stringify(hero, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${hero.name.toLowerCase().replace(/\s+/g, '-')}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast(`Ficha exportada: ${hero.name}`, 'gold');
  };

  const copyHeroSummary = async (hero) => {
    try {
      await navigator.clipboard.writeText(formatCharacterSummary(hero));
      toast(`Resumen copiado: ${hero.name}`, 'heal');
    } catch {
      toast('No se pudo copiar al portapapeles', 'danger');
    }
  };

  const copyHeroCode = async (hero) => {
    try {
      await navigator.clipboard.writeText(encodeCharacterCode(hero));
      toast(`Código copiado: ${hero.name}`, 'gold');
    } catch {
      toast('No se pudo copiar el código', 'danger');
    }
  };

  const importHeroCode = async () => {
    const code = window.prompt('Pega el código del personaje:');
    if (!code) return;
    try {
      const hero = decodeCharacterCode(code);
      const exists = characters.some((c) => c.id === hero.id);
      if (exists) updateCharacter(hero.id, () => hero);
      else addCharacter(hero);
      toast(`Héroe importado: ${hero.name}`, 'heal');
    } catch {
      toast('Código inválido', 'danger');
    }
  };

  const runGroupCheck = () => {
    if (!characters.length) return;
    const dc = Math.max(1, Number(groupCheck.dc) || 10);
    const skillObj = SKILLS.find((s) => s.key === groupCheck.kind);
    const results = characters.map((c) => {
      const bonus = skillObj
        ? skillTotal(c, skillObj)
        : saveTotal(c, groupCheck.kind.replace('save:', ''));
      const d20 = Math.floor(Math.random() * 20) + 1;
      const total = d20 + bonus;
      return { id: c.id, name: c.name, total, ok: total >= dc };
    });
    const passed = results.filter((r) => r.ok).length;
    const groupSuccess = passed >= Math.ceil(characters.length / 2);
    setGroupCheck((g) => ({ ...g, results, groupSuccess }));
    toast(
      `Tirada grupal (${passed}/${characters.length} vs CD ${dc}): ${groupSuccess ? 'Éxito' : 'Fallo'}`,
      groupSuccess ? 'heal' : 'danger',
    );
  };

  const copySessionSummary = async () => {
    const lines = [
      `# Resumen de Sesión — ${activeCampaign?.name || 'Campaña'}`,
      `Héroes (${characters.length}):`,
      ...characters.map(
        (c) =>
          `- **${c.name}** (Nv. ${c.level}) · ${getCharExp(c).toLocaleString('es-ES')} PX · ${c.coins?.po || 0} PO`,
      ),
      `Tesoro común: ${partyLoot.po} PO, ${partyLoot.pp} PP, ${partyLoot.pc} PC`,
    ];
    if (journalEntries.length) {
      lines.push('Notas recientes:');
      journalEntries.slice(0, 5).forEach((j) => lines.push(`- [${j.session} · ${j.tag}] ${j.text}`));
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      toast('Resumen de sesión copiado en Markdown', 'heal');
    } catch {
      toast('No se pudo copiar el resumen', 'danger');
    }
  };

  const confirmDelete = () => {
    if (!pendingDelete) return;
    const deleted = pendingDelete;
    removeCharacter(deleted.id);
    toast(`Ficha de ${deleted.name} eliminada`, 'danger', {
      label: 'Deshacer',
      onClick: () => addCharacter(deleted),
    });
    setPendingDelete(null);
  };

  return (
    <div className="min-h-screen bg-canvas text-text-primary antialiased">
      <header className="sticky top-0 z-30 glass-panel border-b border-outline/40">
        <div className="max-w-[1440px] mx-auto px-lg py-md flex flex-wrap items-center justify-between gap-md">
          <div className="flex items-center gap-md">
            <button
              onClick={() => navigate('/')}
              className="w-10 h-10 rounded-lg bg-surface-2 border-ornate flex items-center justify-center text-accent-gold"
              aria-label="Inicio"
            >
              <Icon name="swords" size={22} />
            </button>
            <div>
              <h1 className="epic-heading font-display text-headline-lg text-text-primary">
                Crónicas de Obsidiana
              </h1>
              <div className="flex items-center gap-xs flex-wrap text-body-sm text-text-secondary">
                <span>Campaña:</span>
                <select
                  aria-label="Seleccionar campaña"
                  value={activeCampaign?.id || 'baldur'}
                  onChange={(e) => {
                    switchCampaign(e.target.value);
                  }}
                  className="bg-surface-2 border-subtle rounded px-xs py-0.5 text-label-sm text-accent-gold focus:outline-none"
                >
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {creatingCampaign ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const created = await createCampaign(newCampaignName);
                      if (created) {
                        setNewCampaignName('');
                        setCreatingCampaign(false);
                        toast(
                          created.isRemote
                            ? 'Campaña compartida creada. Copia la invitación para tu party.'
                            : `Campaña local creada: ${created.name}`,
                          'heal',
                        );
                      }
                    }}
                    className="inline-flex items-center gap-xs"
                  >
                    <input
                      type="text"
                      autoFocus
                      value={newCampaignName}
                      onChange={(e) => setNewCampaignName(e.target.value)}
                      placeholder="Nombre..."
                      className="px-xs py-0.5 rounded bg-surface-2 border-subtle text-label-sm text-text-primary w-28"
                    />
                    <button type="submit" className="text-label-sm text-semantic-hp font-semibold">
                      Crear
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreatingCampaign(false)}
                      className="text-label-sm text-text-muted"
                    >
                      ×
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => setCreatingCampaign(true)}
                    title="Nueva campaña"
                    className="px-xs py-0.5 rounded bg-surface-2 border-subtle text-label-sm text-text-secondary hover:text-accent-gold"
                  >
                    + Nueva
                  </button>
                )}
                {activeCampaign?.role === 'owner' && activeCampaign.inviteCode && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(activeCampaign.inviteCode);
                        toast('Invitación copiada. Compártela solo con tu party.', 'gold');
                      } catch {
                        toast(`Invitación: ${activeCampaign.inviteCode}`, 'gold');
                      }
                    }}
                    title="Copiar invitación privada"
                    className="px-xs py-0.5 rounded bg-surface-2 border-subtle text-label-sm text-accent-gold hover:border-accent-gold/50"
                  >
                    Copiar invitación
                  </button>
                )}
                {isCloudSync ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const code = window.prompt('Código de invitación (32 caracteres):');
                        if (code) joinCampaignByCode(code);
                      }}
                      className="px-xs py-0.5 rounded bg-surface-2 border-subtle text-label-sm text-accent-gold hover:border-accent-gold/50"
                    >
                      Unirse a campaña
                    </button>
                    {activeCampaign?.isRemote ? (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          syncStatus === 'error'
                            ? 'bg-semantic-danger/15 text-semantic-danger'
                            : syncStatus === 'syncing'
                              ? 'bg-semantic-warning/15 text-semantic-warning'
                              : 'bg-semantic-hp/15 text-semantic-hp'
                        }`}
                      >
                        {syncStatus === 'error'
                          ? '● Error de sincronización'
                          : syncStatus === 'syncing'
                            ? '● Conectando…'
                            : `● Sincronizada · ${onlineCount} en línea`}
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.5 rounded-full bg-surface-2 text-text-secondary text-[11px] font-semibold">
                        ● Solo local
                      </span>
                    )}
                  </>
                ) : (
                  <span className="px-1.5 py-0.5 rounded-full bg-surface-2 text-text-secondary text-[11px] font-semibold">
                    ● Solo local
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-sm">
            <input
              ref={searchRef}
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filtrar héroes... (/)"
              aria-label="Filtrar héroes"
              className="px-md py-sm rounded bg-surface-2 border-subtle text-body-sm text-text-primary focus:border-accent-gold focus:outline-none"
            />
            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundEnabled ? 'Silenciar sonidos' : 'Activar sonidos'}
              title={soundEnabled ? 'Sonidos activados' : 'Sonidos silenciados'}
              className="w-9 h-9 rounded bg-surface-2 border-subtle text-text-secondary hover:text-accent-gold flex items-center justify-center transition-colors"
            >
              <Icon name={soundEnabled ? 'volume_up' : 'volume_off'} size={18} />
            </button>
            <BeginnerModeToggle />
            <button
              type="button"
              onClick={() => navigate('/aprender')}
              aria-label="Abrir tutorial para aprender a jugar"
              className="inline-flex min-h-11 items-center gap-xs rounded bg-surface-2 border-subtle px-sm text-label-sm text-text-secondary hover:text-accent-gold"
            >
              <Icon name="school" size={16} />
              <span className="hidden sm:inline">Aprender</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/mesa')}
              className="inline-flex min-h-11 items-center gap-xs rounded bg-surface-2 border-subtle px-md text-label-lg text-text-primary hover:text-accent-gold"
            >
              <Icon name="groups" size={18} />
              <span>Mesa</span>
            </button>
            <button
              onClick={() => navigate('/dm')}
              className="inline-flex min-h-11 items-center gap-xs rounded bg-surface-2 border border-semantic-magic/50 px-md text-semantic-magic hover:bg-surface-hover text-label-lg font-semibold transition-colors"
            >
              <Icon name="shield_person" size={18} />
              <span>Mesa DM</span>
            </button>
            <button
              onClick={() => navigate('/combate')}
              className="inline-flex min-h-11 items-center gap-xs rounded bg-surface-2 border border-accent-gold/50 px-md text-accent-gold hover:bg-surface-hover text-label-lg font-semibold transition-colors"
            >
              <Icon name="swords" size={18} />
              <span>Combate</span>
            </button>
            <div className="hidden items-center gap-sm sm:flex">
              <button
                onClick={exportCharacters}
                className="inline-flex items-center gap-xs px-md py-sm rounded bg-surface-2 border-subtle text-text-secondary hover:text-accent-gold text-label-lg transition-colors"
              >
                <Icon name="download" size={18} />
                <span>Exportar</span>
              </button>
              <button
                onClick={() => importRef.current?.click()}
                className="inline-flex items-center gap-xs px-md py-sm rounded bg-surface-2 border-subtle text-text-secondary hover:text-accent-gold text-label-lg transition-colors"
              >
                <Icon name="upload" size={18} />
                <span>Importar</span>
              </button>
              <button
                type="button"
                onClick={importHeroCode}
                title="Importar personaje por código"
                className="inline-flex items-center gap-xs px-md py-sm rounded bg-surface-2 border-subtle text-text-secondary hover:text-accent-gold text-label-lg transition-colors"
              >
                <Icon name="qr_code" size={18} />
                <span>Código</span>
              </button>
            </div>
            <details
              className="relative sm:hidden"
              onClick={(event) => {
                if (event.target.closest('button')) event.currentTarget.open = false;
              }}
            >
              <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-xs rounded bg-surface-2 border-subtle px-sm text-label-sm text-text-secondary">
                Más
                <Icon name="expand_more" size={16} />
              </summary>
              <div className="absolute right-0 top-full z-50 mt-xs flex w-48 flex-col gap-xs rounded-lg border border-outline/50 bg-surface-1 p-sm shadow-xl">
                <button
                  type="button"
                  onClick={exportCharacters}
                  className="inline-flex min-h-11 items-center gap-sm rounded px-sm text-left text-label-sm text-text-primary hover:bg-surface-2"
                >
                  <Icon name="download" size={18} />
                  Exportar personajes
                </button>
                <button
                  type="button"
                  onClick={() => importRef.current?.click()}
                  className="inline-flex min-h-11 items-center gap-sm rounded px-sm text-left text-label-sm text-text-primary hover:bg-surface-2"
                >
                  <Icon name="upload" size={18} />
                  Importar archivo
                </button>
                <button
                  type="button"
                  onClick={importHeroCode}
                  className="inline-flex min-h-11 items-center gap-sm rounded px-sm text-left text-label-sm text-text-primary hover:bg-surface-2"
                >
                  <Icon name="qr_code" size={18} />
                  Importar por código
                </button>
              </div>
            </details>
            <input
              ref={importRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={importCharacters}
            />
            <button
              onClick={() => navigate('/forja')}
              className="inline-flex items-center gap-xs px-lg py-sm rounded bg-accent-gold text-on-accent-gold font-semibold hover:brightness-110 text-label-lg"
            >
              <Icon name="person_add" size={18} />
              <span>Nuevo Personaje</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1440px] mx-auto px-lg py-xl flex flex-col gap-xl page-enter">
        <section aria-labelledby="campaign-title" className="relative overflow-hidden rounded-lg border border-outline/60">
          <img
            src={campaignBanner}
            alt="La ciudad de Baldur bajo el eclipse de obsidiana, con veleros en el puerto"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-canvas via-canvas/55 to-canvas/5" />
          <div className="absolute inset-0 bg-gradient-to-r from-canvas/70 via-transparent to-transparent" />
          <div className="relative flex flex-col justify-end gap-sm p-lg md:p-xl min-h-[230px] md:min-h-[300px]">
            <span className="inline-flex items-center gap-xs text-label-sm uppercase tracking-[0.25em] text-accent-gold">
              <Icon name="auto_awesome" size={14} />
              Campaña activa
            </span>
            <h2
              id="campaign-title"
              className="epic-heading font-display text-[clamp(26px,4vw,44px)] leading-tight tracking-[2px] text-text-primary drop-shadow-[0_2px_14px_rgba(0,0,0,0.85)]"
            >
              La Caída de Baldur
            </h2>
            <p className="max-w-[36rem] text-body-md text-text-secondary">
              Bajo el eclipse de obsidiana, el sello robado en las catacumbas marca una
              cuenta atrás. Cada héroe cuenta para lo que viene.
            </p>
            <div className="flex flex-wrap gap-sm pt-xs">
              {[
                ['event', 'Sesión #14'],
                ['groups', `${characters.length} héroes`],
                ['trending_up', `Nivel medio ${avgLevel}`],
              ].map(([icon, label]) => (
                <span
                  key={label}
                  className="inline-flex items-center gap-xs px-md py-xs rounded-full bg-canvas/70 backdrop-blur border border-accent-gold/30 text-label-sm text-text-primary"
                >
                  <Icon name={icon} size={14} className="text-accent-gold" />
                  {label}
                </span>
              ))}
            </div>
          </div>
        </section>

        {beginnerMode && (
          <BeginnerTip
            title={characters.length ? `Continúa con ${characters[0].name}` : 'Empieza por tu personaje'}
            action={characters.length
              ? { label: 'Abrir su ficha', onClick: () => navigate(`/hoja/${characters[0].id}`) }
              : { label: 'Crear personaje', onClick: () => navigate('/forja') }}
          >
            {characters.length
              ? 'Consulta sus opciones y pulsa una tirada cuando el DM te lo pida.'
              : 'Crea tu primer héroe. Después podrás consultar sus opciones y tirar dados desde su ficha.'}
          </BeginnerTip>
        )}

        {(playerRecap.summary || playerRecap.objective || playerRecap.nextLead || playerRecap.knownNames) && (
          <section className="rounded-lg border border-semantic-magic/35 bg-surface-1 p-md">
            <div className="mb-sm flex items-center gap-xs">
              <Icon name="history_edu" size={18} className="text-semantic-magic" />
              <h2 className="epic-heading text-title-md text-semantic-magic">Dónde quedó la aventura</h2>
            </div>
            <div className="grid grid-cols-1 gap-sm sm:grid-cols-2">
              {[
                ['Resumen', playerRecap.summary],
                ['Objetivo del grupo', playerRecap.objective],
                ['Siguiente pista', playerRecap.nextLead],
                ['Personas y lugares conocidos', playerRecap.knownNames],
              ].filter(([, value]) => value).map(([label, value]) => (
                <div key={label} className="rounded bg-surface-2 p-sm">
                  <h3 className="text-label-sm font-semibold text-text-primary">{label}</h3>
                  <p className="mt-1 whitespace-pre-wrap text-body-sm text-text-secondary">{value}</p>
                </div>
              ))}
            </div>
            {playerRecap.rewards && (
              <p className="mt-sm text-label-sm text-accent-gold">
                Recompensas: {playerRecap.rewards}
              </p>
            )}
          </section>
        )}

        <section aria-labelledby="roster-heading" className="flex flex-col gap-md">
          <div className="flex flex-wrap items-center justify-between gap-sm">
            <h2 id="roster-heading" className="epic-heading text-headline-lg text-accent-gold">
              Grupo de Aventureros ({heroes.length})
            </h2>
            <span className="text-body-sm text-text-secondary">
              {filter ? `Filtrando por «${filter}»` : 'Selecciona una ficha para abrir su hoja'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-lg items-stretch">
            {heroes.map((hero) => (
              <article
                key={hero.id}
                role="button"
                tabIndex={0}
                onClick={() => navigate(`/hoja/${hero.id}`)}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && navigate(`/hoja/${hero.id}`)}
                className="group relative bg-surface-1 border-subtle rounded-lg overflow-hidden flex flex-col cursor-pointer transition-all duration-200 hover:-translate-y-1 hover:border-accent-gold/50 hover:shadow-[0_16px_40px_rgba(0,0,0,0.5)] focus-visible:border-accent-gold"
              >
                <div className="relative h-44 md:h-48 shrink-0">
                  {hero.portrait ? (
                    <img
                      src={hero.portrait}
                      alt={`Retrato de ${hero.name}`}
                      className="absolute inset-0 w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_15%,#242c40,#0d1119_72%)] flex items-center justify-center">
                      <Icon
                        name={hero.icon || 'shield_person'}
                        size={64}
                        className="text-accent-gold/25"
                      />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-surface-1 via-surface-1/35 to-transparent" />
                  <div className="absolute top-sm right-sm z-10 flex items-center gap-xs opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        copyHeroCode(hero);
                      }}
                      aria-label={`Copiar código de ${hero.name}`}
                      title="Copiar código para compartir"
                      className="w-8 h-8 rounded-full bg-canvas/70 backdrop-blur border border-outline/60 text-text-secondary hover:text-accent-gold hover:border-accent-gold/60 flex items-center justify-center transition-colors"
                    >
                      <Icon name="share" size={16} />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        copyHeroSummary(hero);
                      }}
                      aria-label={`Copiar resumen de ${hero.name}`}
                      title="Copiar resumen"
                      className="w-8 h-8 rounded-full bg-canvas/70 backdrop-blur border border-outline/60 text-text-secondary hover:text-accent-gold hover:border-accent-gold/60 flex items-center justify-center transition-colors"
                    >
                      <Icon name="content_copy" size={16} />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        exportSingleCharacter(hero);
                      }}
                      aria-label={`Exportar ficha de ${hero.name}`}
                      title="Exportar ficha JSON"
                      className="w-8 h-8 rounded-full bg-canvas/70 backdrop-blur border border-outline/60 text-text-secondary hover:text-accent-gold hover:border-accent-gold/60 flex items-center justify-center transition-colors"
                    >
                      <Icon name="download" size={16} />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setPendingDelete(hero);
                      }}
                      aria-label={`Eliminar a ${hero.name}`}
                      className="w-8 h-8 rounded-full bg-canvas/70 backdrop-blur border border-outline/60 text-text-secondary hover:text-semantic-danger hover:border-semantic-danger/60 flex items-center justify-center transition-colors"
                    >
                      <Icon name="delete" size={16} />
                    </button>
                  </div>
                  <div className="absolute inset-x-0 bottom-0 p-md flex items-end justify-between gap-sm">
                    <div className="min-w-0">
                      <span className="inline-block px-sm py-0.5 rounded-full bg-accent-gold/15 backdrop-blur border border-accent-gold/30 text-accent-gold text-label-sm font-bold tabular-data">
                        Nivel {hero.level}
                      </span>
                      <h3 className="epic-heading text-headline-lg text-text-primary mt-xs truncate drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
                        {hero.name}
                      </h3>
                      <p className="text-body-sm text-text-secondary truncate">{hero.classLine}</p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col flex-1 justify-between gap-md p-lg pt-sm">
                  <div className="flex flex-col gap-md">
                    <div className="grid grid-cols-3 gap-sm text-center">
                      <div className="bg-surface-2 border-subtle rounded p-sm">
                        <span className="text-label-sm text-text-secondary block">PG</span>
                        <span className={`font-stat text-stat-lg tabular-data ${hpTextClass(hero)}`}>
                          {hero.hp.current}/{hero.hp.max}
                        </span>
                      </div>
                      <div className="bg-surface-2 border-subtle rounded p-sm">
                        <span className="text-label-sm text-text-secondary block">CA</span>
                        <span className="font-stat text-stat-lg text-accent-gold tabular-data">{hero.ac}</span>
                      </div>
                      <div className="bg-surface-2 border-subtle rounded p-sm">
                        <span className="text-label-sm text-text-secondary block">Inic.</span>
                        <span className="font-stat text-stat-lg text-text-primary tabular-data">
                          {signed(mod(hero.stats.des))}
                        </span>
                      </div>
                    </div>

                    <div className="w-full h-1.5 bg-surface-2 rounded-full overflow-hidden">
                      <div
                        className={
                          hpPct(hero) >= 50
                            ? 'h-full bg-semantic-hp'
                            : hpPct(hero) >= 25
                              ? 'h-full bg-semantic-warning'
                              : 'h-full bg-semantic-danger'
                        }
                        style={{ width: `${hpPct(hero)}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-sm pt-sm border-t border-outline/30">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/hoja/${hero.id}`);
                      }}
                      className="flex-1 py-sm rounded bg-accent-gold text-on-accent-gold font-semibold text-label-lg hover:brightness-110"
                    >
                      Abrir Hoja
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(
                          Object.keys(hero.slots || {}).length ? `/grimorio/${hero.id}` : `/hoja/${hero.id}`,
                        );
                      }}
                      className="px-md py-sm rounded bg-surface-2 border-subtle text-text-secondary hover:text-text-primary text-label-lg"
                    >
                      {Object.keys(hero.slots || {}).length ? 'Grimorio' : 'Equipo'}
                    </button>
                  </div>
                </div>
              </article>
            ))}

            <article className="bg-surface-1/60 border-2 border-dashed border-outline/60 hover:border-accent-gold rounded-lg p-lg flex flex-col items-center justify-center text-center gap-md transition-colors min-h-[340px]">
              <div className="w-14 h-14 rounded-full bg-surface-2 border-ornate flex items-center justify-center text-accent-gold">
                <Icon name="add" size={28} />
              </div>
              <div>
                <h3 className="epic-heading text-title-md text-accent-gold">Forjar Nuevo Héroe</h3>
                <p className="text-body-sm text-text-secondary mt-xs max-w-[20rem]">
                  Asistente progresivo paso a paso: Linaje, Clase, Atributos y Equipo inicial.
                </p>
              </div>
              <button
                onClick={() => navigate('/forja')}
                className="px-lg py-sm rounded bg-surface-2 border border-accent-gold/50 text-accent-gold font-semibold text-label-lg hover:bg-surface-hover"
              >
                Iniciar Creación
              </button>
            </article>
          </div>
        </section>

        <details className="bg-surface-1 border-subtle rounded-lg p-md group">
          <summary className="flex items-center justify-between cursor-pointer list-none">
            <span className="flex items-center gap-sm">
              <Icon name="visibility" size={18} className="text-accent-gold" />
              <span className="epic-heading text-title-md text-accent-gold">
                Exploración y Pasivas del Grupo
              </span>
            </span>
            <Icon
              name="expand_more"
              size={18}
              className="text-text-secondary group-open:rotate-180 transition-transform"
            />
          </summary>
          <div className="mt-md overflow-x-auto flex flex-col gap-md">
            {characters.length > 0 && (
              <div className="flex flex-wrap items-center gap-sm">
                <button
                  type="button"
                  onClick={() => {
                    restParty('short');
                    toast('Descanso corto grupal completado', 'gold');
                  }}
                  className="inline-flex items-center gap-xs px-sm py-xs rounded bg-surface-2 border border-accent-gold/40 text-accent-gold text-label-sm font-semibold hover:bg-surface-hover"
                >
                  <Icon name="coffee" size={14} />
                  Descanso Corto del Grupo
                </button>
                <button
                  type="button"
                  onClick={exportFullCampaign}
                  className="inline-flex items-center gap-xs px-sm py-xs rounded bg-surface-2 border border-accent-gold/40 text-accent-gold text-label-sm font-semibold hover:bg-surface-hover"
                >
                  <Icon name="save" size={14} />
                  Respaldo Campaña
                </button>
                <button
                  type="button"
                  onClick={copySessionSummary}
                  className="inline-flex items-center gap-xs px-sm py-xs rounded bg-surface-2 border border-accent-gold/40 text-accent-gold text-label-sm font-semibold hover:bg-surface-hover"
                >
                  <Icon name="summarize" size={14} />
                  Resumen de Sesión
                </button>
              </div>
            )}
            {characters.length > 0 && (
              <div className="flex flex-wrap items-center gap-xs p-sm rounded bg-surface-2 border-subtle">
                <span className="text-label-sm text-text-secondary font-semibold">Tirada grupal:</span>
                <select
                  value={groupCheck.kind}
                  onChange={(e) => setGroupCheck((g) => ({ ...g, kind: e.target.value }))}
                  className="px-xs py-1 rounded bg-surface-1 border-subtle text-label-sm text-text-primary"
                >
                  <option value="sigilo">Sigilo</option>
                  <option value="percepcion">Percepción</option>
                  <option value="atletismo">Atletismo</option>
                  <option value="save:des">Salv. DES</option>
                  <option value="save:con">Salv. CON</option>
                  <option value="save:sab">Salv. SAB</option>
                </select>
                <span className="text-label-sm text-text-secondary">CD</span>
                <input
                  type="number"
                  min="1"
                  value={groupCheck.dc}
                  onChange={(e) => setGroupCheck((g) => ({ ...g, dc: e.target.value }))}
                  className="w-14 px-xs py-1 rounded bg-surface-1 border-subtle text-label-sm text-text-primary tabular-data"
                />
                <button
                  type="button"
                  onClick={runGroupCheck}
                  className="px-sm py-1 rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold"
                >
                  Tirar grupo
                </button>
                {groupCheck.results && (
                  <div className="flex flex-wrap items-center gap-xs ml-auto">
                    {groupCheck.results.map((r) => (
                      <span
                        key={r.id}
                        className={`px-2 py-0.5 rounded-full text-label-sm tabular-data ${
                          r.ok ? 'bg-semantic-hp/20 text-semantic-hp' : 'bg-semantic-danger/20 text-semantic-danger'
                        }`}
                      >
                        {r.name}: {r.total}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
            {characters.length === 0 ? (
              <div className="flex flex-col items-start gap-sm rounded-lg border border-dashed border-outline/50 bg-surface-2/40 p-md">
                <p className="text-body-sm text-text-secondary">Todavía no hay héroes en esta campaña.</p>
                <button
                  type="button"
                  onClick={() => navigate('/forja')}
                  className="min-h-11 rounded bg-accent-gold px-md text-label-sm font-semibold text-on-accent-gold"
                >
                  Crear el primer personaje
                </button>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-body-sm">
                <thead>
                  <tr className="border-b border-outline/40 text-label-sm text-text-secondary uppercase">
                    <th className="py-xs pr-sm font-semibold">Héroe</th>
                    <th className="py-xs px-sm font-semibold text-center">CA</th>
                    <th className="py-xs px-sm font-semibold text-center">PG</th>
                    <th className="py-xs px-sm font-semibold text-center">Perc.</th>
                    <th className="py-xs px-sm font-semibold text-center">Inv.</th>
                    <th className="py-xs px-sm font-semibold text-center">Persp.</th>
                    <th className="py-xs px-sm font-semibold text-center">Marcha</th>
                    <th className="py-xs px-sm font-semibold text-center">Rol viaje</th>
                    <th className="py-xs pl-sm font-semibold text-right">Vel.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline/20 tabular-data">
                  {characters.map((c) => (
                    <tr key={c.id} className="hover:bg-surface-2/50">
                      <td className="py-xs pr-sm font-semibold text-text-primary">{c.name}</td>
                      <td className="py-xs px-sm text-center text-accent-gold font-bold">{c.ac}</td>
                      <td className={`py-xs px-sm text-center font-semibold ${hpTextClass(c)}`}>
                        {c.hp.current}/{c.hp.max}
                      </td>
                      <td className="py-xs px-sm text-center text-text-primary">{passivePerception(c)}</td>
                      <td className="py-xs px-sm text-center text-text-primary">{passiveInvestigation(c)}</td>
                      <td className="py-xs px-sm text-center text-text-primary">{passiveInsight(c)}</td>
                      <td className="py-xs px-sm text-center">
                        <select
                          value={c.marchOrder || 'Centro'}
                          onChange={(e) => updateCharacter(c.id, (ch) => ({ ...ch, marchOrder: e.target.value }))}
                          className="bg-surface-2 border-subtle rounded px-1 py-0.5 text-label-sm text-text-primary"
                        >
                          <option value="Vanguardia">Vanguardia</option>
                          <option value="Centro">Centro</option>
                          <option value="Retaguardia">Retaguardia</option>
                        </select>
                      </td>
                      <td className="py-xs px-sm text-center">
                        <select
                          value={c.travelRole || 'Ninguno'}
                          onChange={(e) => updateCharacter(c.id, (ch) => ({ ...ch, travelRole: e.target.value }))}
                          className="bg-surface-2 border-subtle rounded px-1 py-0.5 text-label-sm text-text-primary"
                        >
                          <option value="Ninguno">—</option>
                          <option value="Vigía">Vigía</option>
                          <option value="Navegante">Navegante</option>
                          <option value="Rastreador">Rastreador</option>
                        </select>
                      </td>
                      <td className="py-xs pl-sm text-right text-text-secondary">{effectiveSpeedMeters(c).toLocaleString('es-ES')} m</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </details>

        <details className="bg-surface-1 border-subtle rounded-lg p-md group">
          <summary className="flex items-center justify-between cursor-pointer list-none">
            <span className="flex items-center gap-sm">
              <Icon name="savings" size={18} className="text-accent-gold" />
              <span className="epic-heading text-title-md text-accent-gold">
                Tesoro Compartido de la Party
              </span>
            </span>
            <Icon
              name="expand_more"
              size={18}
              className="text-text-secondary group-open:rotate-180 transition-transform"
            />
          </summary>
          <div className="mt-md flex flex-col gap-sm">
            <div className="grid grid-cols-3 gap-sm">
              {[
                ['po', 'PO'],
                ['pp', 'PP'],
                ['pc', 'PC'],
              ].map(([k, lbl]) => (
                <label key={k} className="flex items-center justify-between gap-xs p-sm rounded bg-surface-2 border-subtle text-body-sm">
                  <span className="text-accent-gold font-semibold">{lbl}</span>
                  <input
                    type="number"
                    min="0"
                    value={partyLoot[k] ?? 0}
                    onChange={(e) =>
                      setPartyLoot((l) => ({ ...l, [k]: Math.max(0, Number(e.target.value) || 0) }))
                    }
                    className="w-20 text-right bg-transparent text-text-primary tabular-data focus:outline-none"
                  />
                </label>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const txt = lootItemText.trim();
                if (!txt) return;
                setPartyLoot((l) => ({ ...l, items: [...(l.items || []), txt] }));
                setLootItemText('');
              }}
              className="flex items-center gap-xs"
            >
              <input
                type="text"
                value={lootItemText}
                onChange={(e) => setLootItemText(e.target.value)}
                placeholder="Añadir objeto, gema o llave común..."
                className="flex-1 px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
              />
              <button
                type="submit"
                className="px-sm py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold"
              >
                Añadir
              </button>
            </form>
            {(partyLoot.items || []).length > 0 && (
              <div className="flex flex-wrap gap-xs">
                {partyLoot.items.map((it, idx) => (
                  <span
                    key={`${it}-${idx}`}
                    className="inline-flex items-center gap-xs px-sm py-0.5 rounded bg-surface-2 border-subtle text-label-sm text-text-primary"
                  >
                    {it}
                    <button
                      type="button"
                      onClick={() =>
                        setPartyLoot((l) => ({ ...l, items: l.items.filter((_, i) => i !== idx) }))
                      }
                      className="text-text-muted hover:text-semantic-danger"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </details>

        <details className="bg-surface-1 border-subtle rounded-lg p-md group">
          <summary className="flex items-center justify-between cursor-pointer list-none">
            <span className="flex items-center gap-sm">
              <Icon name="menu_book" size={18} className="text-accent-gold" />
              <span className="epic-heading text-title-md text-accent-gold">Diario de Campaña</span>
            </span>
            <Icon
              name="expand_more"
              size={18}
              className="text-text-secondary group-open:rotate-180 transition-transform"
            />
          </summary>
          <div className="mt-md flex flex-col gap-sm">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const txt = journalForm.text.trim();
                if (!txt) return;
                setJournalEntries((prev) => [
                  { id: crypto.randomUUID(), session: journalForm.session, tag: journalForm.tag, text: txt },
                  ...prev,
                ]);
                setJournalForm((f) => ({ ...f, text: '' }));
              }}
              className="flex flex-wrap items-center gap-xs"
            >
              <input
                type="text"
                value={journalForm.session}
                onChange={(e) => setJournalForm((f) => ({ ...f, session: e.target.value }))}
                className="w-16 px-xs py-xs rounded bg-surface-2 border-subtle text-label-sm text-accent-gold"
                aria-label="Sesión"
              />
              <select
                value={journalForm.tag}
                onChange={(e) => setJournalForm((f) => ({ ...f, tag: e.target.value }))}
                className="px-xs py-xs rounded bg-surface-2 border-subtle text-label-sm text-text-primary"
              >
                {['Misión', 'PNJ', 'Lugar', 'Pista'].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={journalForm.text}
                onChange={(e) => setJournalForm((f) => ({ ...f, text: e.target.value }))}
                placeholder="Añadir entrada de sesión..."
                className="flex-1 min-w-[160px] px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
              />
              <button
                type="submit"
                className="px-sm py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold"
              >
                Guardar
              </button>
            </form>
            <div className="flex flex-wrap gap-1">
              {['Todos', 'Misión', 'PNJ', 'Lugar', 'Pista'].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setJournalFilter(t)}
                  className={`px-2 py-0.5 rounded-full text-label-sm ${
                    journalFilter === t
                      ? 'bg-accent-gold text-on-accent-gold font-semibold'
                      : 'bg-surface-2 text-text-secondary'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            {journalEntries
              .filter((j) => journalFilter === 'Todos' || j.tag === journalFilter)
              .map((j) => (
                <div
                  key={j.id}
                  className="flex items-start justify-between gap-sm p-xs rounded bg-surface-2 border-subtle text-body-sm"
                >
                  <div>
                    <span className="text-accent-gold font-semibold text-label-sm mr-2">
                      [{j.session} · {j.tag}]
                    </span>
                    <span className="text-text-primary">{j.text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setJournalEntries((prev) => prev.filter((x) => x.id !== j.id))}
                    className="text-text-muted hover:text-semantic-danger shrink-0"
                  >
                    ×
                  </button>
                </div>
              ))}
            <textarea
              rows="3"
              value={campaignNotes}
              onChange={(e) => setCampaignNotes(e.target.value)}
              placeholder="Notas libres de la campaña..."
              aria-label="Diario de Campaña"
              className="inline-editable w-full text-body-sm text-text-secondary p-sm rounded bg-surface-2 border-subtle focus:border-accent-gold"
            />
          </div>
        </details>
      </main>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={`¿Eliminar a ${pendingDelete?.name || ''}?`}
        message="La ficha y todo su progreso se borrarán de este dispositivo. Esta acción no se puede deshacer."
        confirmLabel="Eliminar Ficha"
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingImport)}
        variant="neutral"
        title="¿Reemplazar las fichas actuales?"
        message={
          characters.length
            ? `Se reemplazarán las ${characters.length} fichas actuales por ${pendingImport?.length === 1 ? '1 ficha importada' : pendingImport?.length ?? 0 + ' fichas importadas'}. Esta acción no se puede deshacer.`
            : `Se añadirán ${pendingImport?.length === 1 ? '1 ficha importada' : pendingImport?.length ?? 0 + ' fichas importadas'}. Esta acción no se puede deshacer.`
        }
        confirmLabel="Importar y Reemplazar"
        onConfirm={confirmImport}
        onCancel={() => setPendingImport(null)}
      />
    </div>
  );
}
