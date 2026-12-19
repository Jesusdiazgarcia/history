import { dieColor, materials } from '../utils/diceStyle';
import Icon from './Icon';
import './DiceAppearance.css';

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
