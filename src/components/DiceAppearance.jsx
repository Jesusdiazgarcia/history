import { useId } from 'react';
import { dieColor, materials } from '../utils/diceStyle';
import Icon from './Icon';
import './DiceAppearance.css';

// Contorno y facetas de cada dado en la misma escala que el d20.
const shapes = {
  4: ['M50 4 97 87 50 96 3 87Z', 'M3 87 50 4 84 78Z', 'M50 4 97 87 84 78Z M3 87 84 78 97 87 50 96Z'],
  6: ['M6 19 23 6H86L94 17V80L79 94H14L6 86Z', 'M6 19 23 6H86L78 19Z', 'M78 19 86 6 94 17V80L79 94Z'],
  8: ['M50 3 96 50 50 97 4 50Z', 'M4 50 50 3 24 67Z M50 3 96 50 76 67Z', 'M4 50 24 67H76L96 50 50 97Z'],
  10: ['M50 3 97 40 84 73 50 97 16 73 3 40Z', 'M3 40 50 3 33 28 16 73Z M50 3 97 40 67 28 33 28Z', 'M97 40 84 73 67 28Z M16 73 50 79 84 73 50 97Z'],
  12: ['M50 3 79 12 96 39 96 65 74 91 50 97 26 91 4 65 4 39 21 12Z', 'M4 39 21 12 50 3 50 18 18 40Z M50 18V3L79 12 96 39 82 40Z', 'M4 39 18 40 30 76 26 91 4 65Z M26 91 30 76H70L74 91 50 97Z M70 76 82 40 96 39V65L74 91Z'],
  20: ['M50 3 92 27V73L50 97 8 73V27Z', 'M8 27 50 3 50 19 22 69Z M50 3 92 27 78 69 50 19Z', 'M8 73 22 69H78L92 73 50 97Z M92 27V73L78 69Z'],
};

function DieFace({ sides, material }) {
  const id = useId();
  const [outline, light, shadow] = shapes[sides] || shapes[20];
  const ivory = material.id === 'ivory';
  return <svg viewBox="0 0 100 100" className="die-face">
    <defs>
      <linearGradient id={id} x1="0" y1="0" x2=".6" y2="1">
        <stop stopColor={material.light} />
        <stop offset=".46" stopColor={dieColor(material, sides)} />
        <stop offset="1" stopColor="#090b18" />
      </linearGradient>
      <clipPath id={id + '-cut'}><path d={outline} /></clipPath>
    </defs>
    <path d={outline} fill={`url(#${id})`} />
    {material.id !== 'default' && <image href={`/assets/themes/${material.id}/surface.svg`}
      width="100" height="100" clipPath={`url(#${id}-cut)`} opacity=".28" style={{ mixBlendMode: 'soft-light' }} />}
    <g stroke={material.light} strokeLinejoin="round">
      <path d={light} fill="#ffffff3d" />
      <path d={shadow} fill="#0507147a" />
      <path d={outline} fill="none" strokeWidth="2" />
    </g>
    <text x={sides === 6 ? 43 : 50} y={sides === 4 ? 72 : 61} textAnchor="middle"
      fontSize={sides >= 100 ? 16 : sides >= 10 ? 24 : 30} fontWeight="800"
      fill={ivory ? '#24190b' : '#fff8e9'} stroke={ivory ? '#fff9' : '#080915ad'} strokeWidth="3"
      paintOrder="stroke">d{sides}</text>
  </svg>;
}

export function DiceSet({ dice, material }) {
  const columns = dice.length > 6 ? Math.min(6, Math.ceil(dice.length / 2)) : dice.length;
  const narrow = dice.length > 4 && dice.length <= 6 ? 3 : columns;
  return <div className="dice-set" aria-hidden="true" style={{
    '--columns': columns, '--rows': Math.ceil(dice.length / columns),
    '--narrow-columns': narrow, '--narrow-rows': Math.ceil(dice.length / narrow),
  }}>
    {dice.map((sides, index) => <DieFace key={index} sides={sides} material={material} />)}
  </div>;
}

export function DicePreview({ material, sides }) {
  const color = dieColor(material, sides);
  return (
    <div className="die-preview" aria-hidden="true">
      <div className="die-orbit" />
      <svg viewBox="0 0 128 136" width="130" height="138" key={material.id}>
        <defs>
          <linearGradient id="die-shade" x1=".15" x2=".85" y1="0" y2="1">
            <stop stopColor={material.light} />
            <stop offset=".47" stopColor={color} />
            <stop offset="1" stopColor="#080912" />
          </linearGradient>
          <clipPath id="die-face"><path d="M64 4 120 35 120 101 64 132 8 101 8 35Z" /></clipPath>
        </defs>
        <g clipPath="url(#die-face)">
          <rect width="128" height="136" fill="url(#die-shade)" />
          {material.id !== 'default' && <image href={'/assets/themes/' + material.id + '/surface.svg'}
            width="136" height="136" opacity=".36" style={{ mixBlendMode: 'soft-light' }} />}
          <path fill="#fff" opacity=".3" d="M8 35 64 4 64 24Z M8 35 64 24 27 90Z M64 24 120 35 101 90Z" />
          <path fill="#050714" opacity=".47" d="M120 35 120 101 101 90Z M8 101 27 90 64 132Z M64 107 101 90 64 132Z" />
          <path fill={color} opacity=".68" d="M64 24 101 90 27 90Z" />
          <path fill="#fff" opacity=".13" d="M64 24 101 90 64 69 27 90Z" />
          <path d="M64 4V24L8 35 27 90 8 101M64 132V107L27 90 64 24 101 90 64 107M64 24 120 35 101 90 120 101M27 90H101"
            fill="none" stroke={material.light} strokeWidth="1.4" opacity=".82" />
        </g>
        <path d="M64 4 120 35 120 101 64 132 8 101 8 35Z" stroke={material.light} strokeWidth="2" fill="none"/>
        <text x="64" y="80" fill={material.id === 'ivory' ? '#281d14' : '#fff7e6'}
          stroke={material.id === 'ivory' ? '#fff9' : '#140c11aa'} strokeWidth="2" paintOrder="stroke"
          fontSize={sides >= 100 ? 15 : sides >= 10 ? 22 : 27} textAnchor="middle" className="epic-heading" fontWeight="800">d{sides}</text>
      </svg>
    </div>
  );
}

export default function DiceAppearance({ style, onChange, effects, sides }) {
  return <div className="dice-appearance">
    <div className="dice-custom-bar">
      <span>Material · <strong>{style.material.name}</strong></span>
      <button type="button" aria-pressed={effects && style.trails} disabled={!effects}
        aria-label="Estela mágica" title={effects ? 'Estela mágica' : 'Activa los efectos visuales en Preferencias'}
        onClick={() => onChange({ ...style, trails: !style.trails })}>
        <Icon name="auto_awesome" size={16} /> Estela
        <span aria-hidden="true" />
      </button>
    </div>
    <div className="dice-swatches" role="group" aria-label="Material del dado">
      {materials.map(item => <button type="button" key={item.id} title={item.name} aria-label={item.name}
        aria-pressed={item.id === style.material.id} onClick={() => onChange({ ...style, material: item })}
        style={{ '--base': dieColor(item, sides), '--shine': item.light,
          '--pattern': item.id === 'default' ? 'none' : 'url(/assets/themes/' + item.id + '/surface.svg)' }}>
        <span aria-hidden="true" />
      </button>)}
    </div>
  </div>;
}
