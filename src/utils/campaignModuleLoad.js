import { moduleBookId } from './campaignReading';

function createEntries(items, createId) {
  return items.map((item) => ({ ...item, id: createId() }));
}

function mergeEntries(current, incoming, labelKey, createId) {
  const seen = new Set(
    current
      .map((item) => String(item?.[labelKey] || '').trim().toLocaleLowerCase('es'))
      .filter(Boolean),
  );
  const additions = incoming.filter((item) => {
    const label = String(item?.[labelKey] || '').trim().toLocaleLowerCase('es');
    if (!label || seen.has(label)) return false;
    seen.add(label);
    return true;
  });
  return [...current, ...createEntries(additions, createId)];
}

export function buildCampaignModuleLoadPatch(
  current,
  campaignModule,
  mode = 'replace',
  createId = () => crypto.randomUUID(),
) {
  const collection = (key, labelKey) => {
    const existing = Array.isArray(current[key]) ? current[key] : [];
    const incoming = Array.isArray(campaignModule[key]) ? campaignModule[key] : [];
    return mode === 'merge'
      ? mergeEntries(existing, incoming, labelKey, createId)
      : createEntries(incoming, createId);
  };

  const previousPrep = current.sessionPrep && typeof current.sessionPrep === 'object'
    ? current.sessionPrep
    : {};

  const bookId = moduleBookId(campaignModule);
  return {
    director: { ...current.director, bookId },
    quests: collection('quests', 'title'),
    npcs: collection('npcs', 'name'),
    places: collection('places', 'name'),
    sessionPrep: {
      ...previousPrep,
      campaignGuide: {
        bookId,
        name: campaignModule.name,
        levelRange: `${campaignModule.minLevel}–${campaignModule.maxLevel}`,
        hook: campaignModule.hook || '',
        startingPlace: campaignModule.places?.[0]?.name || '',
        synopsis: campaignModule.synopsis || campaignModule.summary || '',
        openingScene: campaignModule.openingScene || '',
        chapters: Array.isArray(campaignModule.chapters)
          ? campaignModule.chapters.map((chapter) => ({ ...chapter }))
          : [],
        twist: campaignModule.twist || '',
        encounters: Array.isArray(campaignModule.encounters)
          ? [...campaignModule.encounters]
          : [],
        rewards: campaignModule.rewards || '',
        dmTips: campaignModule.dmTips || '',
      },
    },
  };
}

export function buildChapterSessionPrepPatch(currentPrep, chapter, campaignGuide) {
  const plan = chapter.sessionPlan || {};
  const candidates = {
    hook: plan.hook || campaignGuide.hook || '',
    startingPlace: plan.startingPlace || campaignGuide.startingPlace || '',
    obstacle: plan.obstacle || '',
    climax: plan.climax || '',
    nextLead: plan.nextLead || campaignGuide.twist || '',
  };
  const patch = {};
  const preserved = [];

  Object.entries(candidates).forEach(([key, value]) => {
    if (typeof currentPrep[key] === 'string' && currentPrep[key].trim()) {
      preserved.push(key);
    } else if (typeof value === 'string' && value.trim()) {
      patch[key] = value;
    }
  });

  return { patch, preserved };
}
