export const RELATION_ATTITUDES = ['Aliado', 'Neutral', 'Hostil'];
export const QUEST_STATUSES = ['Activa', 'Completada', 'Fallida'];

const cleanText = (value) => (typeof value === 'string' ? value.trim() : '');

const listOf = (value) => (Array.isArray(value) ? value : []);

export function describeConsequenceEffects(consequence) {
  if (!consequence) return [];
  const labels = [];
  if (consequence.scene) labels.push('Escena futura · ' + consequence.scene);

  const relationship = consequence.relationship;
  if (relationship) {
    const change = relationship.before === relationship.after
      ? relationship.after
      : relationship.before + ' → ' + relationship.after;
    labels.push(
      'Relación · ' + relationship.npcName + ': ' + change +
      (relationship.note ? ' · ' + relationship.note : ''),
    );
  }

  const quest = consequence.quest;
  if (quest) {
    const change = quest.beforeStatus === quest.afterStatus
      ? quest.afterStatus
      : quest.beforeStatus + ' → ' + quest.afterStatus;
    labels.push(
      'Misión · ' + quest.title + ': ' + change +
      (quest.note ? ' · ' + quest.note : ''),
    );
  }

  if (consequence.reward) labels.push((consequence.offerReward === false ? 'Botín reservado · ' : 'Botín ofrecido · ') + consequence.reward);
  if (consequence.publicText) labels.push('Crónica pública · ' + consequence.publicText);
  return labels;
}

export function applyNarrativeConsequence(topics, campaignState, input, options = {}) {
  const source = topics || {};
  const decision = cleanText(input?.decision);
  if (!decision) return { error: 'Escribe la decisión que genera la consecuencia.' };

  const scene = cleanText(input?.scene);
  const npcId = cleanText(input?.npcId);
  const attitude = cleanText(input?.attitude);
  const relationshipNote = cleanText(input?.relationshipNote);
  const questId = cleanText(input?.questId);
  const requestedQuestStatus = cleanText(input?.questStatus);
  const questNote = cleanText(input?.questNote);
  const reward = cleanText(input?.reward);
  const publicText = cleanText(input?.publicText);
  const offerReward = !!reward && input?.offerReward === true;
  const npcs = listOf(source.npcs);
  const quests = listOf(source.quests);
  const npc = npcId ? npcs.find((item) => item.id === npcId) : null;
  const quest = questId ? quests.find((item) => item.id === questId) : null;

  if (npcId && !npc) return { error: 'El PNJ elegido ya no está en la campaña.' };
  if (questId && !quest) return { error: 'La misión elegida ya no está en la campaña.' };
  if (!scene && !npc && !quest && !reward) {
    return { error: 'Añade al menos una escena, relación, misión o recompensa afectada.' };
  }

  const now = options.now || new Date().toISOString();
  const id = options.id || crypto.randomUUID();
  const nextTopics = { ...source };

  if (scene) {
    const previousLead = cleanText(source.sessionPrep?.nextLead);
    const line = 'Consecuencia: ' + scene;
    const nextLead = previousLead && !previousLead.includes(line)
      ? previousLead + '\n' + line
      : previousLead || line;
    nextTopics.sessionPrep = { ...(source.sessionPrep || {}), nextLead };
  }

  let relationship = null;
  if (npc) {
    const after = RELATION_ATTITUDES.includes(attitude) ? attitude : npc.attitude || 'Neutral';
    nextTopics.npcs = npcs.map((item) => item.id !== npc.id ? item : {
      ...item,
      attitude: after,
      relationshipNote: relationshipNote || item.relationshipNote || decision,
    });
    relationship = {
      npcId: npc.id,
      npcName: npc.name,
      before: npc.attitude || 'Neutral',
      after,
      note: relationshipNote,
    };
  }

  let appliedQuest = null;
  if (quest) {
    const beforeStatus = quest.status || 'Activa';
    const afterStatus = QUEST_STATUSES.includes(requestedQuestStatus) ? requestedQuestStatus : beforeStatus;
    const noteEntry = { text: questNote || decision, createdAt: now };
    const nextNotes = [...listOf(quest.consequenceNotes), noteEntry].slice(-12);
    const updatedQuest = {
      ...quest,
      status: afterStatus,
      consequenceNotes: nextNotes,
    };
    nextTopics.quests = quests.map((item) => item.id === quest.id ? updatedQuest : item);
    const playerQuests = listOf(source.playerQuests);
    if (playerQuests.some((item) => item.id === quest.id) && afterStatus !== beforeStatus) {
      nextTopics.playerQuests = playerQuests.map((item) => item.id !== quest.id ? item : {
        ...item,
        status: afterStatus,
      });
    }
    appliedQuest = {
      questId: quest.id,
      title: quest.title,
      beforeStatus,
      afterStatus,
      note: questNote,
    };
  }

  const consequence = {
    id,
    decision,
    scene,
    relationship,
    quest: appliedQuest,
    reward,
    offerReward,
    publicText,
    createdAt: now,
  };

  if (publicText) {
    nextTopics.campaignDecisions = [
      { id, text: publicText, createdAt: now, source: 'narrative' },
      ...listOf(source.campaignDecisions).filter((item) => item.id !== id),
    ].slice(0, 40);
  }
  nextTopics.narrativeConsequences = [
    consequence,
    ...listOf(source.narrativeConsequences).filter((item) => item.id !== id),
  ].slice(0, 60);

  const campaignPatch = offerReward ? {
    lootOffers: [{
      id: `${id}-reward`,
      name: reward,
      status: 'open',
      interestedCharacterIds: [],
      createdAt: now,
      source: 'narrative-consequence',
      consequenceId: id,
    }, ...listOf(campaignState?.lootOffers)],
  } : null;

  return { topics: nextTopics, campaignPatch, consequence };
}
