import { describe, expect, it } from 'vitest';
import { normalizeMonsterLibrary, removeMonsterTemplate, saveMonsterTemplate } from './monsterLibrary';

describe('biblioteca de monstruos del DM', () => {
  const goblin = { id: 'goblin-a', name: 'Explorador', profile: { attacks: [{ id: 'bow', damage: '1d6' }] } };

  it('descarta entradas corruptas y conserva el perfil personalizado', () => {
    expect(normalizeMonsterLibrary([null, { id: 2, name: 'Mal' }, goblin])).toEqual([goblin]);
  });

  it('actualiza por id y pone la criatura editada al principio', () => {
    const other = { id: 'ogre-a', name: 'Ogro' };
    expect(saveMonsterTemplate([goblin, other], { ...goblin, name: 'Explorador del bosque' })).toEqual([
      { ...goblin, name: 'Explorador del bosque' }, other,
    ]);
  });

  it('elimina una plantilla sin alterar el resto', () => {
    expect(removeMonsterTemplate([goblin, { id: 'ogre-a', name: 'Ogro' }], goblin.id)).toEqual([
      { id: 'ogre-a', name: 'Ogro' },
    ]);
  });
});
