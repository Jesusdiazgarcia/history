import { describe, expect, it } from 'vitest';
import { recordJournalChanges, syncPersonalJournals } from './personalJournal';
import { applyNarrativeConsequence } from './narrativeConsequences';
import { splitDmTopics } from './dmTopicState';
import { comparePending } from './syncStatus';

const roster = [{ id: 'a' }, { id: 'b' }];
const timestamp = i => new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString();
const entry = i => ({ id: 'j' + i, text: 'Evento ' + i, createdAt: timestamp(i) });
const publish = (before, patch, heroes = roster) =>
  recordJournalChanges(before, { ...before, ...patch }, heroes, timestamp(500));

describe('diarios al publicar y sincronizar', () => {
  it.each([99, 100, 101, 135, 500])('se estabiliza con %i eventos y diez relecturas', size => {
    const sharedJournal = Array.from({ length: size }, (_, i) => entry(i));
    const state = publish({}, { sharedJournal });
    expect(state.personalJournals.a).toHaveLength(Math.min(size, 100));
    expect(state.personalJournals.a[0].sourceId).toBe('journal:j' + (size - 1));
    for (let run = 0; run < 10; run++) {
      const reread = publish(state, { sharedJournal: structuredClone(sharedJournal) });
      expect(reread.personalJournals).toBe(state.personalJournals);
      expect(syncPersonalJournals(state, ['a', 'b'])).toBe(state.personalJournals);
    }
  });

  it('evita reinsertar pistas sin fecha y conserva las entradas que siguen vigentes', () => {
    const board = { sceneTitle: 'Puerto', sceneText: 'Llueve', clues: ['Mapa'] };
    const state = publish({}, { playerInfo: { playerBoard: board } });
    const rerender = recordJournalChanges(state, { ...state, playerInfo: structuredClone(state.playerInfo) }, roster, timestamp(505));
    expect(rerender.personalJournals).toBe(state.personalJournals);
    const next = publish(state, { playerInfo: { playerBoard: { ...board, sceneText: 'Ha parado' } } });
    expect(next.personalJournals.a).toHaveLength(2);
    expect(next.personalJournals.a.find(e => e.sourceId === 'scene:Puerto').text).toBe('Ha parado');
    expect(publish(next, { playerInfo: { playerBoard: {} } }).personalJournals).toBe(next.personalJournals);
  });

  it('omite las ausencias y no copia el pasado al incorporar una ficha', () => {
    const absent = publish({}, { sharedJournal: [entry(1)], playerInfo: { attendance: { b: false } } });
    expect(absent.personalJournals.b).toBeUndefined();
    const heroes = [...roster, { id: 'c' }];
    const arrived = publish(absent, { playerInfo: { attendance: { b: true } } }, heroes);
    expect(arrived.personalJournals).toBe(absent.personalJournals);
    const next = publish(arrived, { sharedJournal: [entry(2), entry(1)] }, heroes);
    expect(next.personalJournals.a).toHaveLength(2);
    for (const id of ['b', 'c']) expect(next.personalJournals[id].map(e => e.sourceId)).toEqual(['journal:j2']);
    expect(publish({}, { sharedJournal: [entry(3)] }, []).personalJournals).toBeUndefined();
  });

  it('fusiona dos publicaciones simultáneas, ordena por fecha y respeta el máximo', () => {
    const base = publish({}, { sharedJournal: Array.from({ length: 100 }, (_, i) => entry(i)) });
    const push = i => publish(base, { sharedJournal: [entry(i), ...base.sharedJournal] });
    const packet = state => ({ state, characters: roster });
    const merged = comparePending('campaign', { ...packet(push(102)), baseSnapshot: packet(base) }, packet(push(101)));
    expect(merged.conflicts).toEqual([]);
    const journal = merged.value.state.personalJournals.a;
    expect(journal).toHaveLength(100);
    expect(journal.slice(0, 2).map(e => e.sourceId)).toEqual(['journal:j102', 'journal:j101']);
    expect(new Set(journal.map(e => e.sourceId)).size).toBe(100);
  });
});

describe('límites entre notas del director y datos de la mesa', () => {
  const quest = { id: 'q', status: 'Completada', title: 'Buscar el mapa' };
  const npc = { id: 'n', attitude: 'Hostil', name: 'Guz' };
  const input = {
    decision: 'Secreto del director', questId: 'q', npcId: 'n', relationshipNote: 'Secreto del PNJ',
    questNote: 'Secreto de misión', scene: 'Secreto futuro', reward: 'Secreto del cofre',
  };
  function apply(shared, extra) {
    const topics = { quests: [quest], npcs: [npc], playerQuests: shared ? [quest] : [], campaignDecisions: [] };
    const result = applyNarrativeConsequence(topics, {}, { ...input, ...extra });
    const { publicTopics, privateTopics } = splitDmTopics(result.topics);
    const state = publish({}, { playerInfo: publicTopics, ...result.campaignPatch });
    return { state, privateTopics };
  }
  it.each([true, false])('conserva actitudes y estados y protege las notas con misión compartida = %s', shared => {
    const { state, privateTopics } = apply(shared, {});
    expect(privateTopics.npcs[0].attitude).toBe('Hostil');
    expect(privateTopics.quests[0].status).toBe('Completada');
    expect(privateTopics.quests[0].consequenceNotes[0].text).toBe(input.questNote);
    expect(privateTopics.narrativeConsequences[0].decision).toBe(input.decision);
    expect(state.playerInfo.playerQuests).toHaveLength(shared ? 1 : 0);
    expect(state.personalJournals).toBeUndefined();
    expect(JSON.stringify(state)).not.toContain('Secreto');
  });
  it('solo comparte el texto escrito para el grupo, el estado publicado y el botín autorizado', () => {
    const { state } = apply(true, {
      publicText: 'El barco partió', questStatus: 'Fallida', offerReward: true, reward: 'Poción',
    });
    expect(state.playerInfo.playerQuests[0].status).toBe('Fallida');
    expect(state.lootOffers[0].name).toBe('Poción');
    expect(state.personalJournals.b[0].text).toBe('El barco partió');
    expect(JSON.stringify(state)).not.toContain('Secreto');
  });
});
