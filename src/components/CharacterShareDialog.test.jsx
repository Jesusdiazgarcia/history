import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import CharacterShareDialog from './CharacterShareDialog';
import { encodeCharacterCode } from '../utils/importCharacter';

it('muestra el código completo y la descarga de una ficha', () => {
  const character = { id: 'hero-1', name: 'Iria', level: 3, classLine: 'Clériga', notes: 'Busca una reliquia.' };
  const html = renderToStaticMarkup(<CharacterShareDialog
    character={character}
    onClose={() => {}}
    onDownload={() => {}}
    toast={() => {}}
  />);

  expect(html).toContain('Compartir ficha');
  expect(html).toContain('Código del personaje');
  expect(html).toContain('Descargar ficha');
  expect(html).toContain(encodeCharacterCode(character));
});
