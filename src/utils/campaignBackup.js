import { isBuiltinPdfId } from './campaignLibrary';
import { separateCampaignData } from './campaignState';

const asObject = (value) =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : {};

export function createCampaignBackup({
  campaign,
  combat,
  characters,
  campaignState,
  privateCampaignState,
  exportedAt = new Date().toISOString(),
}) {
  const separated = separateCampaignData(campaignState, privateCampaignState);
  return {
    format: 'obsidiana-campaign-backup',
    version: 4,
    exportedAt,
    campaign: {
      id: campaign?.id || 'baldur',
      name: campaign?.name || 'Campaña',
    },
    ...(combat ? { combat } : {}),
    characters: Array.isArray(characters) ? characters : [],
    campaignState: separated.shared,
    privateCampaignState: separated.privateState,
  };
}

export function normalizeCampaignBackup(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Array.isArray(value.characters)) {
    return null;
  }

  const isCurrentFormat = value.format === 'obsidiana-campaign-backup';
  const hasLegacyBackupData = [
    'campaignState',
    'privateCampaignState',
    'playerInfo',
    'dmTopics',
    'dmTools',
    'partyLoot',
    'journalEntries',
    'campaignNotes',
    'playerPoll',
    'liveTable',
  ].some((key) => Object.prototype.hasOwnProperty.call(value, key));
  if (!isCurrentFormat && !hasLegacyBackupData) return null;
  if (isCurrentFormat && ![1, 2, 3, 4].includes(value.version)) return null;
  if (
    isCurrentFormat &&
    value.version >= 2 &&
    (!value.campaignState || typeof value.campaignState !== 'object' || Array.isArray(value.campaignState) ||
      !value.privateCampaignState || typeof value.privateCampaignState !== 'object' || Array.isArray(value.privateCampaignState))
  ) return null;

  const legacyCampaignState = {
    sharedPartyLoot: value.partyLoot,
    sharedJournal: value.journalEntries,
    sharedNotes: value.campaignNotes,
    playerInfo: value.playerInfo,
    playerPoll: value.playerPoll,
    liveTable: value.liveTable,
  };
  const rawCampaignState = value.campaignState
    ? asObject(value.campaignState)
    : Object.fromEntries(
      Object.entries(legacyCampaignState).filter(([, entry]) => entry !== undefined),
    );
  const legacyPrivateState = {
    dmTopics: value.dmTopics,
    dmTools: value.dmTools,
  };
  const rawPrivateState = {
    ...legacyPrivateState,
    ...asObject(value.privateState),
    ...asObject(value.privateCampaignState),
  };
  const separated = separateCampaignData(rawCampaignState, rawPrivateState);
  const campaignState = separated.shared;
  const privateState = separated.privateState;

  const attachments = isCurrentFormat && value.version >= 3 && Array.isArray(value.pdfAttachments)
    ? value.pdfAttachments : [];
  const library = privateState.pdfLibrary ?? [];
  if (!Array.isArray(attachments) || !Array.isArray(library) ||
      library.some(pdf => typeof pdf?.id !== 'string' || !pdf.id)) return null;
  if (isCurrentFormat && value.version >= 3 &&
      (value.pdfAttachments !== undefined || value.missingPdfs !== undefined)) {
    if (!Array.isArray(value.pdfAttachments) || !Array.isArray(value.missingPdfs)) return null;
    const declared = new Set([...attachments.map(item => item?.id), ...value.missingPdfs]);
    const expected = importedPdfs(privateState);
    if (declared.size !== attachments.length + value.missingPdfs.length || declared.size !== expected.length ||
        expected.some(item => !declared.has(item.id))) return null;
  }
  // Una mesa pública no contiene las fichas privadas de los enemigos.
  const combat = isCurrentFormat && value.version >= 4 ? value.combat : undefined;
  if (combat !== undefined) {
    const entries = combat?.encounter?.entries;
    if (typeof combat?.sharing !== 'boolean' || !Array.isArray(entries) ||
        entries.some(e => !e?.id || typeof e.id !== 'string' ||
          !(e.kind === 'hero' ? typeof e.charId === 'string' : e.kind === 'npc' && typeof e.name === 'string')) ||
        new Set(entries.map(e => e.id)).size !== entries.length ||
        (combat.encounter.activeId && !entries.some(e => e.id === combat.encounter.activeId))) return null;
    if (combat.sharing && campaignState.liveTable &&
        ((combat.encounter.turnId || '') !== (campaignState.liveTable.turnId || '') ||
          !Array.isArray(campaignState.liveTable.combatants) ||
          campaignState.liveTable.combatants.some(c => !entries.some(e => e.id === c?.id)))) return null;
  }
  return {
    combat,
    pdfAttachments: attachments,
    campaign: asObject(value.campaign),
    characters: value.characters,
    campaignState,
    privateCampaignState: privateState,
  };
}

const importedPdfs = state => (Array.isArray(state?.pdfLibrary) ? state.pdfLibrary : [])
  .filter(pdf => !isBuiltinPdfId(pdf.id));
const fileFields = pdf => pdf.kind !== 'adventure-guide' ? ['blob']
  : pdf.adventureOnly === true ? ['adventureBlob'] : ['adventureBlob', 'statsBlob'];

async function encodePdf(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  // Cada bloque salvo el último es múltiplo de tres. Solo el último lleva relleno.
  const chunks = [];
  for (let i = 0; i < bytes.length; i += 24576) {
    chunks.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 24576))));
  }
  return { size: bytes.length, data: chunks.join('') };
}

function decodePdf(file, name) {
  if (!Number.isSafeInteger(file?.size) || file.size <= 0 || typeof file.data !== 'string' ||
      file.data.length !== Math.ceil(file.size / 3) * 4) throw new Error('PDF incompleto');
  const bytes = new Uint8Array(file.size);
  let length = 0;
  for (let i = 0; i < file.data.length; i += 32768) {
    const chunk = atob(file.data.slice(i, i + 32768));
    for (let j = 0; j < chunk.length; j++) bytes[length++] = chunk.charCodeAt(j);
  }
  if (length !== file.size || !new TextDecoder().decode(bytes.subarray(0, 1024)).includes('%PDF-')) {
    throw new Error('Contenido PDF no válido');
  }
  return new File([bytes], name, { type: 'application/pdf' });
}

// Los originales y la guía pertenecen al archivo descargado, nunca al estado compartido.
export async function withCampaignPdfs(backup, readPdf) {
  const pdfAttachments = [];
  const missingPdfs = [];
  for (const pdf of importedPdfs(backup.privateCampaignState ?? backup.campaignState)) {
    const record = await readPdf(pdf.id);
    if (!record || record.campaignId !== backup.campaign.id || fileFields(pdf).some(field => !record[field]?.size)) {
      missingPdfs.push(pdf.id);
      continue;
    }
    const files = {};
    for (const field of fileFields(pdf)) files[field] = await encodePdf(record[field]);
    pdfAttachments.push({ id: pdf.id, sections: record.sections, guide: record.guide, files });
  }
  return { ...backup, version: 4, pdfAttachments, missingPdfs };
}

export function missingPdfNames(backup) {
  const ids = new Set(backup.pdfAttachments.map(item => item.id));
  return importedPdfs(backup.privateCampaignState ?? backup.campaignState)
    .filter(pdf => !ids.has(pdf.id)).map(pdf => pdf.name || pdf.id);
}

export function preparePdfRestore(backup, campaignId) {
  const library = importedPdfs(backup.privateCampaignState ?? backup.campaignState);
  const byId = new Map(library.map(pdf => [pdf.id, pdf]));
  const ids = new Map();
  const records = backup.pdfAttachments.map(item => {
    const pdf = byId.get(item.id);
    if (!pdf || !item.id || typeof item.id !== 'string' || ids.has(item.id) || !Array.isArray(item.sections)) {
      throw new Error('El catálogo de PDF del respaldo no es válido.');
    }
    // Un respaldo puede restaurarse en otra campaña del mismo navegador.
    // Una clave nueva evita reemplazar los originales de la campaña de origen.
    const id = crypto.randomUUID();
    ids.set(item.id, id);
    const record = { ...pdf, id, campaignId, sections: item.sections };
    if (pdf.kind === 'adventure-guide') {
      if (!Array.isArray(item.guide?.scenes) || !Array.isArray(item.guide?.statBlocks)) {
        throw new Error('La guía de aventura del respaldo está incompleta.');
      }
      record.guide = item.guide;
    }
    try {
      for (const field of fileFields(pdf)) {
        const name = field === 'statsBlob' ? pdf.statsName : field === 'adventureBlob' ? pdf.adventureName : pdf.name;
        record[field] = decodePdf(item.files?.[field], name);
      }
    } catch {
      throw new Error(`El PDF «${pdf.name}» está dañado o incompleto. No se restauró la campaña.`);
    }
    return record;
  });

  const state = structuredClone(backup.campaignState);
  const privateState = structuredClone(backup.privateCampaignState ?? {});
  const rename = key => typeof key === 'string'
    ? key.replace(/^[^/]+/, prefix => ids.get(prefix) ?? prefix) : key;
  if (!Array.isArray(privateState.pdfLibrary)) privateState.pdfLibrary = [];
  for (const pdf of privateState.pdfLibrary) {
    if (!isBuiltinPdfId(pdf.id)) pdf.id = ids.get(pdf.id) ?? pdf.id;
  }
  for (const topics of [state.dmTopics, privateState.dmTopics, state.playerInfo]) {
    if (topics?.playerBoard?.sceneId) topics.playerBoard.sceneId = rename(topics.playerBoard.sceneId);
    const director = topics?.director;
    if (!director) continue;
    director.bookId = rename(director.bookId);
    for (const field of ['positions', 'routes', 'drafts', 'pages', 'lastRead']) {
      if (director[field]) director[field] = Object.fromEntries(
        Object.entries(director[field]).map(([key, value]) => [rename(key), value]));
    }
  }
  const combat = structuredClone(backup.combat);
  // Los respaldos antiguos solo tenían la proyección pública de la partida.
  // Tras avisar al DM, evitar que los jugadores actúen sobre un turno sin encuentro.
  if (!combat?.sharing) {
    delete state.liveTable;
    delete state.combatSession;
    delete state.combatTargets;
  }
  const remapScene = ref => {
    if (!ref || typeof ref !== 'object') return;
    ref.bookId = rename(ref.bookId);
    ref.sceneId = rename(ref.sceneId);
  };
  remapScene(combat?.encounter?.sceneRef);
  for (const result of state.encounterResults || []) remapScene(result?.sceneRef);
  return { records, state, privateState, combat };
}
