import { useId } from 'react';

const SHIELD_PATH = 'M12 4h94l8 11v80l-55 48L4 95V15z';
const INNER_SHIELD_PATH = 'M17 10h84l7 9v73l-49 43-49-43V19z';

/** Emblema heráldico de Clase de Armadura usado en las fichas y vistas de combate. */
export default function ArmorShield({
  value,
  className = 'h-16 w-[3.1rem]',
  label = 'CA',
  showLabel = true,
  title,
}) {
  const rawId = useId();
  const uid = `ac-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const accessibleLabel = title || `${label}: ${value}`;
  const digits = String(value ?? '').length;
  const numberSize = digits > 2 ? 34 : showLabel ? 47 : 50;

  return (
    <span className={`inline-block shrink-0 ${className}`} role="img" aria-label={accessibleLabel} title={accessibleLabel}>
      <svg viewBox="0 0 118 147" className="h-full w-full" aria-hidden="true">
        <defs>
          <linearGradient id={`${uid}-steel`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#667487" />
            <stop offset="34%" stopColor="#364151" />
            <stop offset="70%" stopColor="#202835" />
            <stop offset="100%" stopColor="#141a23" />
          </linearGradient>
          <linearGradient id={`${uid}-gold`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--accent-gold)" />
            <stop offset="100%" stopColor="var(--accent-gold)" stopOpacity="0.72" />
          </linearGradient>
        </defs>
        <path
          d={SHIELD_PATH}
          fill={`url(#${uid}-steel)`}
          stroke="var(--text-secondary)"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path
          d={INNER_SHIELD_PATH}
          fill="none"
          stroke={`url(#${uid}-gold)`}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path d="M14 18h90M14 25h90" fill="none" stroke="var(--text-primary)" strokeOpacity="0.13" />
        <path d="M22 34h74" fill="none" stroke="var(--accent-gold)" strokeOpacity="0.48" />
        {showLabel && (
          <text
            x="59"
            y="57"
            fill="var(--accent-gold)"
            fontFamily="Georgia, 'Times New Roman', serif"
            fontSize="27"
            fontWeight="700"
            letterSpacing="2.2"
            textAnchor="middle"
          >
            {label}
          </text>
        )}
        <text
          x="59"
          y={showLabel ? 96 : 92}
          fill="var(--text-primary)"
          fontFamily="Georgia, 'Times New Roman', serif"
          fontSize={numberSize}
          fontWeight="700"
          textAnchor="middle"
        >
          {value}
        </text>
        <path d="M45 110h28" fill="none" stroke="var(--accent-gold)" strokeOpacity="0.8" strokeWidth="1.5" />
        <path d="m59 113 3 4-3 4-3-4z" fill="var(--accent-gold)" fillOpacity="0.9" />
      </svg>
    </span>
  );
}
