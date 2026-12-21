import { afterEach, describe, expect, it, vi } from 'vitest';
import { classifyItem, equipmentBySlot, itemRarity } from './inventoryVisual';
import { buildProgressionTree } from './progressionTree';
import { appendDeed, summarizeDeeds } from './deeds';
import { syncPersonalJournals } from './personalJournal';
import { resolvePortraitStates } from './portraitStates';
import { resolveAmbienceMode } from './dynamicAmbience';
import {
  createCooperativeAction,
  normalizeCooperativeActions,
  setCooperativeStatus,
  toggleCooperativeReady,
} from './cooperativeActions';
import { checkMechanic, queueTip, markMechanicLearned, readLearnedMechanics } from './contextualLearning';
import { spellStats } from './character';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('inventario visual', () => {
  it('clasifica equipo por ranura y calcula rareza', () => {
    expect(classifyItem({ name: 'Espada larga +1' })).toBe('main');
    expect(classifyItem({ name: 'Escudo de madera' })).toBe('off');
    expect(classifyItem({ name: 'Armadura de placas' })).toBe('body');
    expect(classifyItem({ name: 'Poción de curación' })).toBe('consumable');
    expect(itemRarity({ name: 'Espada +2' }).id).toBe('raro');
    expect(itemRarity({ name: 'Reliquia legendaria' }).id).toBe('legendario');
    expect(itemRarity({ name: 'Daga', rarity: 'Poco común' }).id).toBe('pocoComun');
  });

  it('solo coloca objetos equipados en la silueta', () => {
    const slots = equipmentBySlot([
      { name: 'Cota de malla', equipped: true },
      { name: 'Daga', equipped: false },
      { name: 'Anillo de protección', equipped: true },
    ]);
    expect(slots.body).toHaveLength(1);
    expect(slots.accessory).toHaveLength(1);
    expect(slots.main).toHaveLength(0);
  });
});

describe('árbol de habilidades', () => {
  it('muestra la subclase y no repite ataque extra en multiclase', () => {
    const single = buildProgressionTree({ classLine: 'Guerrero (Campeón) 5', level: 5 });
    expect(single.branches[0].subclass).toBe('Campeón');
    expect(single.branches[0].nodes.some((node) => node.title === 'Campeón')).toBe(true);

    const multi = buildProgressionTree({ classLine: 'Guerrero 5 / Bárbaro 5', level: 10 });
    const extraAttacks = multi.branches.flatMap((branch) => branch.nodes)
      .filter((node) => node.title === 'Ataque extra');
    expect(extraAttacks).toHaveLength(1);
    expect(multi.next.length).toBeLessThanOrEqual(5);
  });
});

describe('hazañas y diario personal', () => {
  it('resume hazañas y conserva un id aunque falte en la entrada', () => {
    const map = appendDeed({}, 'h1', { type: 'damage', amount: 12, id: undefined });
    expect(map.h1[0].id).toBeTruthy();
    const summarized = summarizeDeeds([
      ...map.h1,
      { type: 'heal', amount: 5 },
      { type: 'decisive', amount: 9 },
      { type: 'rescue' },
      { type: 'assist' },
      { type: 'great' },
    ]);
    expect(summarized).toEqual({
      damage: 12, healing: 5, decisive: 1, rescues: 1, assists: 1, great: 1,
    });
  });

  it('guarda primero lo más reciente y evita duplicados al sincronizar', () => {
    const state = {
      sharedJournal: [
        { id: 'old', text: 'Viejo', tag: 'Pista', createdAt: '2026-01-01T00:00:00.000Z' },
        { id: 'new', text: 'Nuevo', tag: 'PNJ', createdAt: '2026-12-20T00:00:00.000Z' },
      ],
      playerInfo: {
        campaignDecisions: [{ id: 'd1', text: 'Ayudar a la aldea', createdAt: '2026-06-01T00:00:00.000Z' }],
      },
    };
    const first = syncPersonalJournals(state, ['h1']);
    expect(first.h1.map((entry) => entry.sourceId)).toEqual([
      'journal:new',
      'decision:d1',
      'journal:old',
    ]);
    const stored = { ...state, personalJournals: first };
    expect(syncPersonalJournals(stored, ['h1'])).toBe(first);
  });

  it('sincroniza varias sesiones y personajes sin perder el orden ni duplicar', () => {
    const sessionOne = {
      sharedJournal: [
        { id: 'j2', tag: 'PNJ', text: 'Conocí a Mara', createdAt: '2026-01-10T20:00:00.000Z' },
        { id: 'j1', tag: 'Pista', text: 'Puerta oculta', createdAt: '2026-01-10T18:00:00.000Z' },
      ],
      playerInfo: {
        campaignDecisions: [{ id: 'd1', text: 'Abrir el cofre', createdAt: '2026-01-10T19:00:00.000Z' }],
      },
    };
    const first = syncPersonalJournals(sessionOne, ['h1', 'h2']);
    expect(first.h1.map((entry) => entry.sourceId)).toEqual([
      'journal:j2', 'decision:d1', 'journal:j1',
    ]);
    expect(first.h2.map((entry) => entry.sourceId)).toEqual(
      first.h1.map((entry) => entry.sourceId),
    );
    expect(first.h1[0].id).toBe('pj:h1:journal:j2');
    expect(first.h2[0].id).toBe('pj:h2:journal:j2');

    const sessionTwo = {
      ...sessionOne,
      sharedJournal: [
        { id: 'j4', tag: 'Misión', text: 'Rescatar al herrero', createdAt: '2026-02-02T21:00:00.000Z' },
        { id: 'j3', tag: 'Pista', text: 'Mapa roto', createdAt: '2026-02-02T19:00:00.000Z' },
        ...sessionOne.sharedJournal,
      ],
      playerInfo: {
        ...sessionOne.playerInfo,
        campaignDecisions: [
          { id: 'd2', text: 'Volver al puerto', createdAt: '2026-02-02T20:00:00.000Z' },
          ...sessionOne.playerInfo.campaignDecisions,
        ],
        worldConsequences: [
          { id: 'w1', text: 'El puente cayó', createdAt: '2026-02-02T20:30:00.000Z' },
        ],
      },
    };
    const second = syncPersonalJournals({ ...sessionTwo, personalJournals: first }, ['h1', 'h2'], sessionOne);
    const expectedOrder = [
      'journal:j4', 'world:w1', 'decision:d2', 'journal:j3',
      'journal:j2', 'decision:d1', 'journal:j1',
    ];
    expect(second.h1.map((entry) => entry.sourceId)).toEqual(expectedOrder);
    expect(second.h2.map((entry) => entry.sourceId)).toEqual(expectedOrder);
    expect(second.h1.filter((entry) => entry.category === 'discovery')).toHaveLength(2);
    expect(second.h1.filter((entry) => entry.category === 'event')).toHaveLength(4);
    expect(second.h1.filter((entry) => entry.category === 'relationship')).toHaveLength(1);
    expect(syncPersonalJournals({ ...sessionTwo, personalJournals: second }, ['h1', 'h2']))
      .toBe(second);

    const sessionThree = {
      ...sessionTwo,
      sharedJournal: [
        { id: 'j5', tag: 'Pista', text: 'Sello del rey', createdAt: '2026-03-03T18:00:00.000Z' },
        ...sessionTwo.sharedJournal,
      ],
    };
    const onlyH1 = syncPersonalJournals({ ...sessionThree, personalJournals: second }, ['h1'], sessionTwo);
    expect(onlyH1.h1[0].sourceId).toBe('journal:j5');
    expect(onlyH1.h2).toBe(second.h2);
    const returned = syncPersonalJournals({ ...sessionThree, personalJournals: onlyH1 }, ['h1', 'h2'], sessionThree);
    expect(returned).toBe(onlyH1);
    expect(returned.h2[0].sourceId).toBe('journal:j4');
    expect(returned.h2).toHaveLength(7);
  });

  it('separa las hazañas por personaje y conserva el orden entre sesiones', () => {
    let map = {};
    map = appendDeed(map, 'h1', { type: 'damage', amount: 10, id: 'd1' });
    map = appendDeed(map, 'h2', { type: 'heal', amount: 7, id: 'd2' });
    map = appendDeed(map, 'h1', { type: 'assist', label: 'Ayudó a H2', id: 'd3' });
    map = appendDeed(map, 'h1', { type: 'decisive', amount: 22, label: 'Ogro', id: 'd4' });
    map = appendDeed(map, 'h2', { type: 'great', amount: 15, label: 'Crítico', id: 'd5' });
    expect(map.h1.map((deed) => deed.id)).toEqual(['d4', 'd3', 'd1']);
    expect(map.h2.map((deed) => deed.id)).toEqual(['d5', 'd2']);
    expect(summarizeDeeds(map.h1)).toEqual({
      damage: 10, healing: 0, decisive: 1, rescues: 0, assists: 1, great: 0,
    });
    expect(summarizeDeeds(map.h2)).toEqual({
      damage: 0, healing: 7, decisive: 0, rescues: 0, assists: 0, great: 1,
    });
  });
});

describe('estados visuales', () => {
  it('detecta condiciones activas y la muerte del personaje o del combate', () => {
    const states = resolvePortraitStates(
      { conditions: ['Envenenado', 'Concentración'], hp: { current: 5 }, concentration: 'Bendición' },
      { conditions: ['Congelado', 'Paralizado'] },
    );
    expect(states.map((state) => state.id)).toEqual(['poisoned', 'frozen', 'paralyzed', 'concentrating']);
    expect(resolvePortraitStates({ hp: { current: 0 } }).map((state) => state.id)).toEqual(['unconscious']);
    expect(resolvePortraitStates({}, { hp: 4, dead: true }).map((state) => state.id)).toEqual(['unconscious']);
  });
});

describe('ambientación dinámica', () => {
  const now = Date.parse('2026-12-20T12:00:00.000Z');

  it('respeta el modo elegido por el DM', () => {
    expect(resolveAmbienceMode({ ambienceMode: 'victory' }, { now })).toBe('victory');
  });

  it('prioriza el combate sobre el campamento y detecta peligro por PG', () => {
    const live = { liveTable: { round: 1 } };
    expect(resolveAmbienceMode({ ...live, camp: { type: 'short' } }, { now })).toBe('combat');
    expect(resolveAmbienceMode(
      { ...live, camp: { type: 'short' } },
      { now, characters: [{ hp: { current: 2, max: 20 } }] },
    )).toBe('danger');
    expect(resolveAmbienceMode({ camp: { type: 'long' } }, { now })).toBe('rest');
  });

  it('muestra victoria durante la ventana reciente y vuelve a exploración', () => {
    const results = [{ outcome: 'Victoria', createdAt: '2026-12-20T11:58:00.000Z' }];
    expect(resolveAmbienceMode({ encounterResults: results }, { now })).toBe('victory');
    expect(resolveAmbienceMode({ encounterResults: results }, { now: now + 10 * 60 * 1000 })).toBe('exploration');
  });
});

describe('acciones cooperativas y aprendizaje contextual', () => {
  it('valida acciones, marca listos y cambia su estado', () => {
    expect(createCooperativeAction({ kind: 'combined', leaderId: 'a', allyId: 'b', allyName: 'B' })).toBeNull();
    const action = createCooperativeAction({
      kind: 'combined', leaderId: 'a', leaderName: 'A', allyId: 'b', allyName: 'B', targetName: 'Ogro',
    });
    expect(action?.status).toBe('preparada');
    const ready = toggleCooperativeReady([action], action.id, 'a');
    expect(ready[0]).toMatchObject({ status: 'preparada', readyBy: ['a'] });
    expect(toggleCooperativeReady(ready, action.id, 'a')[0]).toMatchObject({ status: 'preparada', readyBy: [] });
    const both = toggleCooperativeReady(ready, action.id, 'b');
    expect(both[0].status).toBe('lista');
    expect(setCooperativeStatus(both, action.id, 'resuelta', 'c')[0].status).toBe('lista');
    expect(setCooperativeStatus(both, action.id, 'resuelta', 'a')[0].status).toBe('resuelta');
    expect(normalizeCooperativeActions([{ kind: 'strategy', leaderId: 'a', title: 'Plan' }, { kind: 'x' }]))
      .toHaveLength(1);
    expect(createCooperativeAction({ kind: 'strategy', leaderId: 'a' })).toBeNull();
  });

  it('calcula la magia con aptitud o datos incompletos sin devolver NaN', () => {
    expect(spellStats({ level: 5, casting: 'none', stats: { car: 16 } })).toEqual({ dc: 14, attack: 6 });
    expect(spellStats({ level: 5, stats: { car: 14, sab: 16 } })).toEqual({ dc: 13, attack: 5 });
    expect(spellStats({ level: 5 })).toEqual({ dc: 11, attack: 3 });
  });

  it('encola ataque y daño sin sobrescribir consejos ni repetir los aprendidos', () => {
    const pending = ['attack-roll','damage-roll','damage-roll','inexistente','help']
      .reduce((q,id) => queueTip(q,['help'],id), []);
    expect(pending).toEqual(['attack-roll','damage-roll']);
    expect(checkMechanic('save')).toBe('saving-throw');
    expect(checkMechanic('ability')).toBe('ability-check');
  });

  it('mantiene el aprendizaje por campaña en memoria si el navegador bloquea el almacenamiento', () => {
    vi.stubGlobal('localStorage', { getItem(){throw Error()}, setItem(){throw Error()} });
    markMechanicLearned('offline-a','attack-roll');
    expect(readLearnedMechanics('offline-a')).toEqual(['attack-roll']);
    expect(readLearnedMechanics('offline-b')).toEqual([]);
  });

  it('recuerda cada mecánica una sola vez por campaña', () => {
    const store = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, value),
    });
    expect(readLearnedMechanics('c1')).toEqual([]);
    expect(markMechanicLearned('c1', 'attack-roll')).toEqual(['attack-roll']);
    expect(markMechanicLearned('c1', 'attack-roll')).toEqual(['attack-roll']);
    expect(readLearnedMechanics('c2')).toEqual([]);
    store.set('dd5e-learned-mechanics-c1', 'no-json');
    expect(readLearnedMechanics('c1')).toEqual([]);
  });
});
