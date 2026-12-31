import { buildAdventureDmGuide, extractPdfText, formatCampaignSections } from './pdfText';
import { isBuiltinPdfId, loadBuiltinPdfRecord } from './campaignLibrary';

const DB_NAME = 'dd5e-pdfs';
const STORE_NAME = 'files';
const DB_VERSION = 1;

const openDatabase = () =>
  new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Este navegador no puede guardar archivos.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('campaignId', 'campaignId');
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('No se pudo abrir el archivo.'));
  });

const runRequest = async (mode, action) => {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, mode);
      const store = transaction.objectStore(STORE_NAME);
      const request = action(store);
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error || new Error('No se pudo completar la operación.'));
      request.onerror = () => reject(request.error || new Error('No se pudo guardar el PDF.'));
    });
  } finally {
    db.close();
  }
};

export const savePdfFile = (record) => runRequest('readwrite', (store) => store.put(record));

export async function restorePdfFiles(records) {
  if (!records.length) return;
  const db = await openDatabase();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(new Error('No se pudieron guardar los PDF. Revisa el espacio disponible.'));
      try {
        const store = tx.objectStore(STORE_NAME);
        for (const record of records) store.add(record);
      } catch (error) {
        tx.abort();
        reject(error);
      }
    });
  } finally {
    db.close();
  }
}

export const getPdfFile = (id) => runRequest('readonly', (store) => store.get(id));

// Las guías antiguas conservan sus archivos y los identificadores usados por los borradores.
export async function getCampaignGuide(id) {
  if (isBuiltinPdfId(id)) return loadBuiltinPdfRecord(id);
  const record = await getPdfFile(id);
  if (!record?.guide || record.guide.version >= 6) return record;
  if (!record.adventureBlob || !record.statsBlob) return record;
  try {
    const adventure = await extractPdfText(record.adventureBlob, null, { ocr: false });
    const stats = await extractPdfText(record.statsBlob, null, { ocr: false });
    const guide = buildAdventureDmGuide(adventure.text, stats.text, record.guide, adventure.pageTexts);
    if (!guide.scenes.length || !guide.statBlocks.length) return record;
    const ids = new Set(guide.scenes.map(scene => scene.id));
    if (record.guide.scenes?.some(scene => !ids.has(scene.id))) return record;
    const updated = { ...record, guide, sections: formatCampaignSections(adventure.text, adventure.pageTexts).sections };
    await savePdfFile(updated);
    return updated;
  } catch {
    // Una guía legible se puede seguir usando aunque falle la actualización local.
    return record;
  }
}

export const deletePdfFile = (id) => runRequest('readwrite', (store) => store.delete(id));

export const deleteCampaignPdfs = (campaignId) => runRequest('readwrite', store => {
  const cursor = store.index('campaignId').openCursor(campaignId);
  cursor.onsuccess = () => {
    if (!cursor.result) return;
    cursor.result.delete();
    cursor.result.continue();
  };
  return cursor;
});
