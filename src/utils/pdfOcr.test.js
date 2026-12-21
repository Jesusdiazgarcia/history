import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWorker } from 'tesseract.js';
import { openOcr } from './pdfOcr';

vi.mock('tesseract.js', () => ({
  createWorker: vi.fn(),
  PSM: { AUTO: 3 },
}));

const globals = {
  window: globalThis.window,
  document: globalThis.document,
};

afterEach(() => {
  vi.clearAllMocks();
  globalThis.window = globals.window;
  globalThis.document = globals.document;
});

describe('OCR local', () => {
  it('cancela la carga del modelo y libera el worker sin dejar recursos abiertos', async () => {
    globalThis.window = { location: { origin: 'http://localhost' } };
    let resolveWorker;
    const worker = {
      setParameters: vi.fn().mockResolvedValue(undefined),
      recognize: vi.fn(),
      terminate: vi.fn().mockResolvedValue(undefined),
    };
    createWorker.mockReturnValue(new Promise(resolve => { resolveWorker = resolve; }));
    const controller = new AbortController();
    const loading = openOcr('spa', controller.signal);
    controller.abort();
    resolveWorker(worker);
    await expect(loading).rejects.toMatchObject({ name: 'AbortError' });
    expect(worker.terminate).toHaveBeenCalledTimes(1);
    expect(worker.setParameters).not.toHaveBeenCalled();
  });

  it('cancela el reconocimiento, limpia el canvas y cierra el worker al terminar', async () => {
    globalThis.window = { location: { origin: 'http://localhost' } };
    const canvas = { width: 0, height: 0 };
    globalThis.document = { createElement: vi.fn(() => canvas) };
    const worker = {
      setParameters: vi.fn().mockResolvedValue(undefined),
      recognize: vi.fn(() => new Promise(() => {})),
      terminate: vi.fn().mockResolvedValue(undefined),
    };
    createWorker.mockResolvedValue(worker);
    const engine = await openOcr('eng');
    const controller = new AbortController();
    const page = {
      getViewport: ({ scale }) => ({ width: 100 * scale, height: 120 * scale }),
      render: () => ({ promise: Promise.resolve() }),
    };
    const scanning = engine.recognize(page, controller.signal);
    controller.abort();
    await expect(scanning).rejects.toMatchObject({ name: 'AbortError' });
    expect(canvas.width).toBe(0);
    expect(canvas.height).toBe(0);
    await engine.close();
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });
});
