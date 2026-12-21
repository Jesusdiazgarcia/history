import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { indexSceneLinks } from '../utils/sceneLinks';
import ScenePaths from './ScenePaths';

const scene = { id: 'a', title: 'Emboscada', narration: 'La mercader Lía entrega una llave. Atacan dos lobos. Ver mapa 2.' };
const index = indexSceneLinks({
  scenes: [scene],
  mapLines: [{ page: 5, line: 'Mapa 2: El paso' }],
  statBlocks: [{ id: 'wolf', title: 'Lobo', details: ['CA 13', 'PG 11', '50 PX'] }],
});
const props = {
  index, scene, scenes: [scene], director: {}, book: { id: 'b' }, pdfUrl: 'blob:aventura',
  heroes: [1, 2, 3].map(n => ({ name: 'P' + n, level: 1, hp: { current: 10, max: 10 } })),
};

it('muestra las asociaciones y el enlace a la página del mapa en la vista del director', () => {
  const html = renderToStaticMarkup(<ScenePaths {...props} draft={{}} />);
  expect(html).toContain('Lía');
  expect(html).toContain('llave');
  expect(html).toContain('href="blob:aventura#page=5"');
  expect(html).toContain('2 en combate');
  expect(html).toContain('Revisar encuentro en la mesa');
  expect(html).toContain('Medio');
});

it('recalcula el reto al revisar la cantidad y oculta el traslado si no hay enemigos', () => {
  const render = count => renderToStaticMarkup(<ScenePaths {...props} draft={{ lineups: { scene: { wolf: { count } } } }} />);
  expect(render(1)).toContain('Trivial');
  expect(render(3)).toContain('Mortal');
  expect(render(0)).not.toContain('Revisar encuentro en la mesa');
  expect(render(-1)).not.toContain('Revisar encuentro en la mesa');
});
