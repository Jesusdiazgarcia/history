import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  attackSound, createCombatEventReader, hasCoinReward, proposalSound,
  readSoundSettings, saveSoundSettings, soundLabels, subscribeSoundSettings,
} from './gameSound';
import { logEvent, turnId } from './combatSession';
import { createLiveTableSnapshot } from './sessionBoard';
import { createSoundPlayer } from './soundPlayer';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('sonidos de la partida', () => {
  it('aplica el silencio y el volumen de otra pestaña sin reenviar los cambios', () => {
    const data = new Map();
    const storage = { getItem: k => data.get(k), setItem: vi.fn((k,v) => data.set(k,v)) };
    const target = new EventTarget();
    target.localStorage = storage;
    vi.stubGlobal('window', target);
    vi.stubGlobal('localStorage', storage);
    const receive = vi.fn();
    const unsubscribe = subscribeSoundSettings(receive);
    const notify = key => target.dispatchEvent(Object.assign(new Event('storage'), { storageArea: storage, key }));
    const muted = { volume: 0, lastVolume: 64, effects: false };
    saveSoundSettings(muted);
    notify('dd5e-characters-v1');
    expect(receive).not.toHaveBeenCalled();
    notify('dd5e-sound-v1');
    expect(receive).toHaveBeenLastCalledWith(muted);
    saveSoundSettings({ ...muted, volume: 64 });
    notify('dd5e-atmosphere-v1');
    expect(receive).toHaveBeenLastCalledWith({ ...muted, volume: 64 });
    expect(storage.setItem).toHaveBeenCalledTimes(4);
    unsubscribe();
    notify('dd5e-sound-v1');
    expect(receive).toHaveBeenCalledTimes(2);
  });

  it('distingue dos iniciativas del mismo héroe en la misma ronda de una resincronización', () => {
    const snapshot = id => createLiveTableSnapshot({
      entries: [{ id: 'h', kind: 'hero', charId: 'a' }],
      activeId: 'h', nameOf: () => 'Aldric', round: 1, turnId: id,
    });
    expect(turnId(snapshot('primera'))).toBe(turnId(snapshot('primera')));
    expect(turnId(snapshot('primera'))).not.toBe(turnId(snapshot('segunda')));
    expect(turnId(snapshot(''))).not.toBe(turnId({ ...snapshot(''), round: 2 }));
  });

  it('recupera en orden todas las acciones nuevas incluso si el último evento es un turno sin sonido', () => {
    const history = [{ id: 'viejo', cue: 'coins' }];
    const read = createCombatEventReader(history);
    expect(read(history)).toEqual([]);
    const first = logEvent({ log: history }, { id: 'a', cue: 'magic' });
    const second = logEvent(first, { id: 'b', cue: 'sword', critical: true });
    const third = logEvent(second, { id: 'c', icon: 'flag' });
    expect(read(third.log)).toEqual([first.log[0], second.log[0], third.log[0]]);
    expect(read(first.log)).toEqual([]);
    expect(read(third.log)).toEqual([]);
    expect(read(logEvent(third, { id: 'd', cue: 'magic' }).log)).toEqual([{ id: 'd', cue: 'magic' }]);
  });

  it.each([
    ['Mordisco', 'bite'], ['Garras', 'claws'], ['Garrote Grande', 'impact'], ['Golpe', 'impact'],
    ['Bastón', 'impact'], ['Arco largo', 'projectile'], ['Ballesta ligera', 'projectile'],
    ['Jabalina', 'projectile'], ['Cimitarra', 'sword'], ['Llama Sagrada', 'magic'],
  ])('elige el efecto de %s en combate y en la mesa compartida', (name, cue) => {
    expect(attackSound({ name })).toBe(cue);
    expect(proposalSound({ kind: 'attack', index: 0 }, { hero: { attacks: [{ name }] } })).toBe(cue);
  });

  it('respeta los dos silenciadores antiguos y recuerda el último volumen', () => {
    const store = new Map([['dd5e-sound-v1', 'false'], ['dd5e-atmosphere-v1', '{"volume":42,"effects":false}']]);
    vi.stubGlobal('localStorage', { getItem: key => store.get(key), setItem: (k,v) => store.set(k,v) });
    expect(readSoundSettings()).toEqual({ volume: 0, lastVolume: 42, effects: false });
    store.set('dd5e-sound-v1', 'true');
    store.set('dd5e-atmosphere-v1', '{"volume":0}');
    expect(readSoundSettings().volume).toBe(0);
    const next = { volume: 0, lastVolume: 27, effects: true };
    saveSoundSettings(next);
    expect(readSoundSettings()).toEqual(next);
  });

  it('distingue ataques físicos, conjuros, reacciones y entrega de oro', () => {
    expect(attackSound({ name: 'Espada larga' })).toBe('sword');
    expect(attackSound({ name: 'Ataque de conjuro' })).toBe('magic');
    const hero = { attacks: [{ name: 'Truco', bonusSource: 'spell' }] };
    expect(proposalSound({ kind: 'attack', index: 0 }, { hero })).toBe('magic');
    expect(proposalSound({ kind: 'reaction' }, { spell: {} })).toBe('magic');
    expect(proposalSound({ kind: 'trade' }, { gold: 3 })).toBe('coins');
    expect(proposalSound({ kind: 'trade' }, { item: {} })).toBeNull();
    expect(hasCoinReward([{ xp: 120, po: 0 }])).toBe(false);
    expect(hasCoinReward([{ xp: 0 }, { pc: 1 }])).toBe(true);
  });
});

function audioFixture() {
  const sources = [];
  const contexts = [];
  const param = () => ({
    setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(), setTargetAtTime: vi.fn(),
  });
  const node = () => ({ connect: other => other, disconnect: vi.fn() });
  const source = () => {
    const voice = { ...node(), frequency: param(), start: vi.fn(), stop: vi.fn() };
    sources.push(voice);
    return voice;
  };
  class AudioContext {
    currentTime = 1;
    state = 'running';
    sampleRate = 48000;
    destination = {};
    close = vi.fn(async () => { this.state = 'closed'; });
    createOscillator = source;
    createBufferSource = source;
    createBiquadFilter = () => ({ ...node(), frequency: param() });
    createBuffer = (_, size) => ({ getChannelData: () => new Float32Array(size) });
    createGain = () => {
      const volume = { ...node(), gain: param() };
      this.master ??= volume;
      return volume;
    };
    constructor() { contexts.push(this); }
  }
  vi.stubGlobal('document', { hidden: false });
  vi.stubGlobal('window', { AudioContext });
  const player = createSoundPlayer();
  player.setVolume(40);
  return { player, contexts, sources };
}

describe('mezcla de audio', () => {
  it('separa ataques idénticos de acciones diferentes en el mismo lote y en lotes consecutivos', () => {
    const { player, sources } = audioFixture();
    player.play(['claws', 'claws', 'desconocido']);
    player.play(['claws']);
    expect(sources).toHaveLength(9);
    const starts = sources.map(voice => voice.start.mock.calls[0][0]);
    expect(starts[3]).toBeGreaterThan(starts[2]);
    expect(starts[6]).toBeGreaterThan(starts[5]);
    player.setVolume(0);
    player.play(['claws']);
    expect(sources).toHaveLength(9);
    player.setVolume(40);
    player.play(['claws']);
    expect(sources[9].start).toHaveBeenCalledWith(1);
  });

  it('comparte una sola salida, detiene cada voz y desconecta al silenciar', () => {
    const { player, contexts, sources } = audioFixture();
    for (const cue of Object.keys(soundLabels)) {
      const before = sources.length;
      player.play(cue);
      expect(sources.length).toBeGreaterThan(before);
    }
    player.ambient(220, 4);
    expect(contexts).toHaveLength(1);
    const [ctx] = contexts;
    expect(ctx.master.gain.value).toBe(.4);
    for (const voice of sources) {
      expect(voice.stop.mock.calls[0][0]).toBeGreaterThan(voice.start.mock.calls[0][0]);
    }
    player.setVolume(75);
    expect(ctx.master.gain.setTargetAtTime).toHaveBeenCalledWith(.75, 1, expect.any(Number));
    player.setVolume(0);
    expect(ctx.master.disconnect).toHaveBeenCalledOnce();
    expect(ctx.close).toHaveBeenCalledOnce();
    player.play('sword');
    player.unlock();
    expect(contexts).toHaveLength(1);
    player.setVolume(40);
    player.play('heal');
    expect(contexts).toHaveLength(2);
  });

  it('evita ecos por curaciones grupales y avisos simultáneos', () => {
    vi.useFakeTimers();
    const { player, sources, contexts } = audioFixture();
    player.play('heal');
    const count = sources.length;
    player.play('heal');
    player.play('notice');
    vi.advanceTimersByTime(200);
    expect(sources).toHaveLength(count);
    contexts[0].currentTime += 1;
    player.play('heal');
    expect(sources).toHaveLength(count * 2);
  });

  it('ignora pestañas ocultas, señales desconocidas y navegadores sin Web Audio', () => {
    const { player, contexts } = audioFixture();
    player.play('unknown');
    document.hidden = true;
    player.play('magic');
    expect(contexts).toHaveLength(0);
    document.hidden = false;
    vi.stubGlobal('window', {});
    expect(() => player.play('coins')).not.toThrow();
  });
});
