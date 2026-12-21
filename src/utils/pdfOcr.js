import { createWorker, PSM } from 'tesseract.js';
import { arrangePage } from './pdfLayout';

export async function openOcr(language = 'spa', signal) {
  signal?.throwIfAborted();
  const base = new URL(import.meta.env.BASE_URL + 'ocr/', window.location.origin).href;
  const worker = await new Promise((resolve, reject) => {
    createWorker(language === 'eng' ? 'eng' : 'spa', 1, {
      workerPath: base + 'worker.min.js', workerBlobURL: false,
      corePath: base, langPath: base, cacheMethod: 'none',
      errorHandler: reject,
    }).then(resolve, reject);
  });
  try {
    signal?.throwIfAborted();
    await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO });
    signal?.throwIfAborted();
  } catch (error) {
    await worker.terminate().catch(() => {});
    throw error;
  }
  return {
    close: () => worker.terminate(),
    async recognize(page, scanSignal) {
      scanSignal?.throwIfAborted();
      const baseView = page.getViewport({ scale: 1 });
      const scale = Math.min(3, 2500 / Math.max(baseView.width, baseView.height));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      try {
        await page.render({ canvas, viewport }).promise;
        scanSignal?.throwIfAborted();
        const { data } = await cancellableScan(worker, canvas, scanSignal);
        const rawLines = (data.blocks || []).flatMap(block => block.paragraphs.flatMap(p => p.lines))
          .filter(line => line.text.trim());
        const lines = rawLines.map(({ bbox, text }) => ({
          x: bbox.x0 / canvas.width, right: bbox.x1 / canvas.width,
          y: bbox.y1 / canvas.height, height: (bbox.y1 - bbox.y0) / canvas.height,
          text: text.trim(),
        }));
        const pageLines = rawLines.map(({ bbox, text }) => ({
          x: bbox.x0, right: bbox.x1, y: bbox.y1, height: bbox.y1 - bbox.y0, text: text.trim(),
        }));
        const arranged = pageLines.length ? arrangePage(pageLines, canvas.height) : { text: data.text };
        return { ...arranged, confidence: data.confidence, lines };
      } finally {
        canvas.width = canvas.height = 0;
      }
    },
  };
}

// Al cancelar, el finally de extractPdfText termina el worker inmediatamente.
async function cancellableScan(worker, canvas, signal) {
  const scan = worker.recognize(canvas, {}, { blocks: true, text: true });
  if (!signal) return scan;
  let abort;
  const cancelled = new Promise((_, reject) => {
    abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
  });
  try {
    return await Promise.race([scan, cancelled]);
  } finally {
    signal.removeEventListener('abort', abort);
  }
}
