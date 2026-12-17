import { useId } from 'react';

const SHIELD_PATH =
  'M1 1h16.6c1.3 0 2 .7 2.4 1.8l.6 1.4c.2.5.3.7.5.7s.3-.2.5-.7l.6-1.4C22.4 1.7 23.1 1 24.4 1H41v33L21 53.6 1 34Z';

/**
 * Escudo de acero con la Clase de Armadura.
 * El tamaño se controla con className (alto y ancho); el dibujo se escala solo.
 */
export default function ArmorShield({
  value,
  className = 'h-16 w-[3.1rem]',
  label = 'CA',
  showLabel = true,
  title,
}) {
  const rawId = useId();
  const uid = `ac-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const text = title || `${label}: ${value}`;
  const digits = String(value ?? '').length;
  const numberSize = digits > 2 ? 13 : showLabel ? 20.5 : 23;

  return (
    <span className={`inline-block shrink-0 ${className}`} role="img" aria-label={text} title={text}>
      <svg viewBox="0 0 42 54" className="h-full w-full" aria-hidden="true">
        <defs>
          <linearGradient id={`${uid}-steel`} x1="0" y1="0" x2="0.9" y2="1">
            <stop offset="0%" stopColor="#5b6675" />
            <stop offset="28%" stopColor="#333b47" />
            <stop offset="52%" stopColor="#454f5e" />
            <stop offset="74%" stopColor="#242a33" />
            <stop offset="100%" stopColor="#151a21" />
          </linearGradient>
          <linearGradient id={`${uid}-sheen`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
            <stop offset="45%" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.08" />
          </linearGradient>
          <clipPath id={`${uid}-clip`}>
            <path d={SHIELD_PATH} />
          </clipPath>
        </defs>
        <path
          d={SHIELD_PATH}
          fill={`url(#${uid}-steel)`}
          stroke="var(--text-primary)"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        <g clipPath={`url(#${uid}-clip)`}>
          <rect x="0" y="0" width="42" height="54" fill={`url(#${uid}-sheen)`} />
          <path d="M-4 30 46 6v6L-4 36Z" fill="#ffffff" opacity="0.07" />
        </g>
        {showLabel && (
          <text
            x="21"
            y="20.5"
            fill="#eae4d8"
            fontFamily="Georgia, 'Times New Roman', serif"
            fontSize="10"
            fontWeight="700"
            letterSpacing="2.4"
            textAnchor="middle"
          >
            {label}
          </text>
        )}
        <text
          x="21"
          y={showLabel ? 38 : 36}
          fill="#ffffff"
          fontFamily="Georgia, 'Times New Roman', serif"
          fontSize={numberSize}
          fontWeight="700"
          textAnchor="middle"
        >
          {value}
        </text>
      </svg>
    </span>
  );
}
