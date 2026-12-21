import { describe, expect, it } from 'vitest';
import {
  applyNarrativeConsequence,
  describeConsequenceEffects,
} from './narrativeConsequences';
import { splitDmTopics } from './dmTopicState';

const baseTopics = {
  sessionPrep: { nextLead: 'Volver al puerto' },
  npcs: [{ id: 'npc-1', name: 'Capitán', attitude: 'Neutral' }],
  quests: [{ id: 'quest-1', title: 'Recuperar el mapa', status: 'Activa' }],
  playerQuests: [{ id: 'quest-1', title: 'Recuperar el mapa', status: 'Activa' }],
  campaignDecisions: [],
  narrativeConsequences: [],
};

const baseCampaign = { lootOffers: [{ id: 'old-offer', name: 'Poción', status: 'open' }] };

describe('consecuencias narrativas', () => {
  it('registra una decisión y modifica escena, relación, misión y recompensa', () => {
    const result = applyNarrativeConsequence(baseTopics, baseCampaign, {
      decision: 'El grupo perdonó al capitán y le devolvió el mapa.',
      publicText: 'El capitán ha vuelto al puerto.',
      offerReward: true,
      scene: 'La guardia abrirá la puerta del puerto.',
      npcId: 'npc-1',
      attitude: 'Aliado',
      relationshipNote: 'Ofrece refugio en la guardia.',
      questId: 'quest-1',
      questStatus: 'Completada',
      questNote: 'El capitán reveló la ruta secreta.',
      reward: '150 PO prometidos por el capitán.',
    }, { id: 'cons-1', now: '2026-12-20T12:00:00.000Z' });

    expect(result.error).toBeUndefined();
    expect(result.topics.sessionPrep.nextLead).toBe(
      'Volver al puerto\nConsecuencia: La guardia abrirá la puerta del puerto.',
    );
    expect(result.topics.npcs[0]).toMatchObject({
      attitude: 'Aliado',
      relationshipNote: 'Ofrece refugio en la guardia.',
    });
    expect(result.topics.quests[0].status).toBe('Completada');
    expect(result.topics.quests[0].consequenceNotes[0].text).toBe('El capitán reveló la ruta secreta.');
    expect(result.topics.playerQuests[0].status).toBe('Completada');
    expect(result.topics.playerQuests[0].consequenceNotes).toBeUndefined();
    expect(result.campaignPatch.lootOffers[0]).toMatchObject({
      id: 'cons-1-reward',
      name: '150 PO prometidos por el capitán.',
      status: 'open',
      consequenceId: 'cons-1',
    });
    expect(result.campaignPatch.lootOffers[1]).toEqual(baseCampaign.lootOffers[0]);
    expect(result.topics.campaignDecisions[0]).toMatchObject({
      id: 'cons-1',
      text: 'El capitán ha vuelto al puerto.',
      source: 'narrative',
    });
    expect(result.topics.narrativeConsequences[0]).toMatchObject({
      id: 'cons-1',
      decision: 'El grupo perdonó al capitán y le devolvió el mapa.',
      scene: 'La guardia abrirá la puerta del puerto.',
      reward: '150 PO prometidos por el capitán.',
      relationship: {
        npcId: 'npc-1',
        npcName: 'Capitán',
        before: 'Neutral',
        after: 'Aliado',
        note: 'Ofrece refugio en la guardia.',
      },
      quest: {
        questId: 'quest-1',
        title: 'Recuperar el mapa',
        beforeStatus: 'Activa',
        afterStatus: 'Completada',
        note: 'El capitán reveló la ruta secreta.',
      },
    });
    expect(describeConsequenceEffects(result.consequence)).toEqual([
      'Escena futura · La guardia abrirá la puerta del puerto.',
      'Relación · Capitán: Neutral → Aliado · Ofrece refugio en la guardia.',
      'Misión · Recuperar el mapa: Activa → Completada · El capitán reveló la ruta secreta.',
      'Botín ofrecido · 150 PO prometidos por el capitán.',
      'Crónica pública · El capitán ha vuelto al puerto.',
    ]);
    expect(baseTopics.sessionPrep.nextLead).toBe('Volver al puerto');
    expect(baseTopics.npcs[0].attitude).toBe('Neutral');
    expect(baseTopics.quests[0].status).toBe('Activa');
  });

  it('una misión privada no se publica al aplicar una consecuencia', () => {
    const topics = { ...baseTopics, playerQuests: [] };
    const result = applyNarrativeConsequence(topics, {}, {
      decision: 'El grupo falló la promesa.',
      questId: 'quest-1',
      questStatus: 'Fallida',
    }, { id: 'cons-2', now: '2026-12-20T12:00:00.000Z' });
    expect(result.topics.quests[0].status).toBe('Fallida');
    expect(result.topics.quests[0].consequenceNotes[0].text).toBe('El grupo falló la promesa.');
    expect(result.topics.playerQuests).toEqual([]);
    expect(result.campaignPatch).toBeNull();
  });

  it('rechaza decisiones vacías, efectos vacíos y referencias inexistentes', () => {
    expect(applyNarrativeConsequence(baseTopics, baseCampaign, {}).error).toContain('decisión');
    expect(applyNarrativeConsequence(baseTopics, baseCampaign, {
      decision: 'Solo una nota',
    }).error).toContain('al menos una');
    expect(applyNarrativeConsequence(baseTopics, baseCampaign, {
      decision: 'PNJ perdido',
      npcId: 'npc-x',
    }).error).toContain('PNJ');
    expect(applyNarrativeConsequence(baseTopics, baseCampaign, {
      decision: 'Misión perdida',
      questId: 'quest-x',
    }).error).toContain('misión');
  });

  it('mantiene las consecuencias narrativas como datos privados del DM', () => {
    const result = applyNarrativeConsequence(baseTopics, baseCampaign, {
      decision: 'El grupo ayudó al capitán.',
      reward: 'Mapa del puerto',
    }, { id: 'cons-3', now: '2026-12-20T12:00:00.000Z' });
    const { publicTopics, privateTopics } = splitDmTopics(result.topics);
    expect(privateTopics.narrativeConsequences).toHaveLength(1);
    expect(publicTopics.narrativeConsequences).toBeUndefined();
    expect(publicTopics.campaignDecisions).toHaveLength(0);
    expect(result.campaignPatch).toBeNull();
    expect(privateTopics.narrativeConsequences[0].reward).toBe('Mapa del puerto');
  });
});
