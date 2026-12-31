import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { SharedMap } from './TacticalBoard';

const hero = { id:'h', characterId:'alba', kind:'hero', name:'Alba' };
const enemy = { id:'e', kind:'enemy', name:'Enemigo 1' };
function renderBoard(activeId, fog = [], enemyName = 'Enemigo 1') {
  const combatants = [hero, enemy].map(c => ({ ...c, active:c.id === activeId }));
  combatants[1].name = enemyName;
  const map = { tokens:[{ id:'h', tile:0, cover:2 }, { id:'e', tile:1 }], fog };
  return renderToStaticMarkup(<SharedMap table={{ combatants, map }} heroId="alba"
    targetId="e" onTarget={() => {}} movement={4.5} />);
}

it('distingue el turno del objetivo y muestra los metros restantes sin animaciones', () => {
  const html = renderBoard('h');
  expect(html).toContain('Tu turno');
  expect(html).toContain('Te quedan 4,5 m');
  expect(html).toContain('A1 · Alba · Tú · Turno actual · Cobertura +2');
  expect(html).toContain('B1 · Enemigo 1 · Quitar objetivo');
  expect(html.match(/class="turn-ring"/g)).toHaveLength(1);
  expect(renderBoard(null)).not.toContain('turn-ring');
});

it('omite la miniatura, el objetivo y la distancia de un enemigo oculto aunque llegue su casilla', () => {
  const html = renderBoard('e', [1]);
  expect(html).toContain('Turno en curso');
  expect(html).toContain('Sin objetivos visibles');
  expect(html).not.toContain('Enemigo 1');
  expect(html).not.toContain('turn-ring');
  expect(html).not.toContain('map-line');
});

it('mantiene el aviso del turno propio aunque la casilla esté cubierta', () => {
  const html = renderBoard('h', [0]);
  expect(html).toContain('Tu turno');
  expect(html).not.toContain('turn-ring');
  expect(html).not.toContain('Cobertura +2');
  expect(html).not.toContain('map-line');
});

it('muestra nombres completos junto a las fichas del tablero compartido', () => {
  const html = renderBoard('h', [], 'Capitán de la guardia');

  expect(html).toContain('class="shared-piece-name" title="Capitán de la guardia">Capitán de la guardia</span>');
  expect(html).toContain('B1 · Capitán de la guardia · Quitar objetivo');
  expect(html).toContain('data-label-side="below"');
  expect(html).toContain('data-label-side="above"');
});
