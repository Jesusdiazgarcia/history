import { expect, it } from 'vitest';
import { arrangePage } from './pdfLayout';

const rowBlock = (text, x, y, height = 10) => ({ x, right: x + 240, y, height, text });

it('detecta las columnas antes de unir fragmentos de la misma fila', () => {
  for (const gap of [10, 20]) {
    const items = [1, 2, 3, 4].flatMap((i) => [
      rowBlock('Izquierda ' + i, 30, i * 20),
      rowBlock('Derecha ' + i, 270 + gap, i * 20),
    ]);
    const { text, uncertain } = arrangePage(items, 600);
    expect(uncertain, 'hueco ' + gap).toBe(false);
    expect(text).toMatch(/Izquierda 1[\s\S]*Izquierda 4[\s\S]*Derecha 1[\s\S]*Derecha 4/);
  }
});

it('conserva la frase de la columna izquierda ante el título grande de un recuadro', () => {
  const items = [
    { x: 41, right: 155, y: 54, height: 16, text: 'Grandes opciones' },
    { x: 53, right: 293, y: 67, height: 9, text: 'Si los jugadores recuperan la varita, se vuelve inmediatamente' },
    { x: 41, right: 293, y: 77, height: 9, text: 'obvio que está dañada.' },
    { x: 319, right: 533, y: 77, height: 22, text: 'Polimorfismo verdadero' },
    { x: 330, right: 522, y: 55, height: 22, text: 'Varita modificada del' },
    { x: 312, right: 556, y: 93, height: 9, text: 'Formada por una ramita.' },
  ];
  const { text, uncertain } = arrangePage(items, 841);
  expect(uncertain).toBe(false);
  expect(text).toMatch(/Grandes opciones\n\nSi los jugadores recuperan la varita, se vuelve inmediatamente\nobvio que está dañada\./);
  expect(text).toMatch(/Varita modificada del Polimorfismo verdadero/);
  expect(text).not.toMatch(/obvio que está dañada\. Polimorfismo/);
});

it('mantiene una tabla de atributos en una sola línea y no la convierte en columnas', () => {
  const labels = ['FUE', 'DES', 'CON', 'INT', 'SAB', 'CAR'];
  const items = labels.map((text, i) => ({ x: 71 + i * 34, right: 87 + i * 34, y: 442, height: 10, text }));
  items.push({ x: 64, right: 266, y: 457, height: 10, text: '13 (+1) 12 (+1) 17 (+3) 8 (-1) 11 (+0) 10 (+0)' });
  const { text } = arrangePage(items, 600);
  expect(text.split('\n').filter(Boolean)).toEqual([
    'FUE DES CON INT SAB CAR',
    '13 (+1) 12 (+1) 17 (+3) 8 (-1) 11 (+0) 10 (+0)',
  ]);
});
