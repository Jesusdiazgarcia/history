import { afterEach, expect, it, vi } from 'vitest';
import { saveLocalJson } from './localSave';

afterEach(() => vi.unstubAllGlobals());

it('rechaza la escritura sin borrar el borrador y permite reintentar cuando hay espacio', () => {
  const notify = vi.fn();
  const data = new Map([['draft', 'Enano'], ['heroes', '[]']]);
  const setItem = vi.fn((key, value) => data.set(key, value))
    .mockImplementationOnce(() => { throw new DOMException('Sin espacio', 'QuotaExceededError'); });
  vi.stubGlobal('localStorage', { setItem });
  const heroes = [{ name: 'Enano' }];
  expect(saveLocalJson('heroes', heroes, 'la ficha', notify)).toBe(false);
  expect(notify).toHaveBeenCalledWith(expect.stringContaining('Libera espacio'), 'danger');
  expect(data.get('draft')).toBe('Enano');
  expect(data.get('heroes')).toBe('[]');
  expect(saveLocalJson('heroes', heroes, 'la ficha', notify)).toBe(true);
  expect(JSON.parse(data.get('heroes'))).toEqual(heroes);
  expect(notify).toHaveBeenCalledTimes(1);
});
