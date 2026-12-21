import { getMonsterArtwork } from '../data/monsterArtwork';

const SIZE_CLASSES = {
  sm: 'h-9 w-9',
  md: 'h-12 w-12',
  lg: 'h-16 w-16',
  xl: 'h-28 w-28 sm:h-40 sm:w-40',
  fill: 'h-full w-full',
};

export default function MonsterPortrait({ name, size = 'md', className = '' }) {
  const artwork = getMonsterArtwork(name);
  if (!artwork) return null;

  const isFill = size === 'fill';
  const frame = isFill
    ? 'h-full w-full bg-[#e8dfcf]'
    : `rounded-lg border border-accent-gold/35 bg-surface-2 ${SIZE_CLASSES[size] || SIZE_CLASSES.md}`;
  const imageClass = isFill
    ? 'h-full w-full object-cover object-center'
    : 'h-full w-full object-contain p-1';

  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden ${frame} ${className}`}
    >
      {artwork.layers ? (
        <>
          <img
            src={artwork.layers[0]}
            alt=""
            loading="lazy"
            className={imageClass}
          />
          <img
            src={artwork.layers[1]}
            alt=""
            loading="lazy"
            className="absolute left-1/2 top-1/2 h-1/2 w-1/2 -translate-x-1/2 -translate-y-1/2 object-contain"
          />
        </>
      ) : (
        <img
          src={artwork.src}
          alt=""
          loading="lazy"
          className={imageClass}
        />
      )}
      {isFill && (
        <span
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,rgba(104,72,40,0.10),rgba(245,237,216,0.18)_55%,rgba(76,48,27,0.12))] mix-blend-multiply"
        />
      )}
    </span>
  );
}
