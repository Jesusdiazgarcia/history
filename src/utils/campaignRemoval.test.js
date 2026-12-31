import { expect, it } from 'vitest';
import { campaignAction, clearCampaignStorage, withoutCampaign } from './campaignRemoval';

it('distingue eliminar del dispositivo, borrar para todos y salir con el rol real', () => {
  expect(campaignAction({ id: 'baldur' })).toBe('local');
  expect(campaignAction({ id: 'a', isRemote: true, role: 'owner' })).toBe('delete');
  expect(campaignAction({ id: 'a', isRemote: true, role: 'member' })).toBe('leave');
  expect(campaignAction({ id: 'a', isRemote: true })).toBeNull();
});

it('al quitar la última partida abre una local vacía sin recuperar la anterior', () => {
  const local = { id: 'baldur' };
  const shared = { id: 'b', isRemote: true };
  expect(withoutCampaign([local, shared], local.id)).toEqual([shared]);
  const next = withoutCampaign([local], local.id);
  expect(next).toHaveLength(1);
  expect(next[0].id).not.toBe(local.id);
  expect(next[0].isRemote).toBe(false);
});

it('limpia los datos antiguos y conserva los de otra campaña con un nombre de clave parecido', () => {
  const keys = new Set(['dd5e-characters-v1', 'dd5e-campaign-notes-v1', 'dd5e-combat-v1',
    'dd5e-characters-baldur-2', 'dd5e-campaign-state-baldur', 'dd5e-campaign-private-state-baldur',
    'dd5e-player-notes-v1-baldur-ada', 'dd5e-tactical-maps-v1-baldur']);
  clearCampaignStorage({ removeItem: key => keys.delete(key) }, { id: 'baldur' }, 'guest', [{ id: 'ada' }]);
  expect([...keys]).toEqual(['dd5e-characters-baldur-2']);
});

it('no toca la selección, las notas ni las copias pendientes de otra cuenta', () => {
  const keys = new Set(['dd5e-table-character-me:c', 'dd5e-table-character-other:c',
    'dd5e-player-notes-v1-me:c-ada', 'dd5e-player-notes-v1-other:c-ada', 'dd5e-pending-campaign-other:c']);
  clearCampaignStorage({ removeItem: key => keys.delete(key) }, { id: 'c', isRemote: true }, 'me', [{ id: 'ada' }]);
  expect([...keys]).toEqual(['dd5e-table-character-other:c', 'dd5e-player-notes-v1-other:c-ada', 'dd5e-pending-campaign-other:c']);
});
