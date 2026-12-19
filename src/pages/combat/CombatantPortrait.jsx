import Icon from '../../components/Icon';
import { ClassFrame } from '../../components/GameArt';
import MonsterPortrait from '../../components/MonsterPortrait';
import { getMonsterArtwork } from '../../data/monsterArtwork';

const PORTRAIT_SIZE_CLASSES = {
  sm: 'h-9 w-9',
  md: 'h-12 w-12',
  lg: 'h-16 w-16',
  xl: 'h-28 w-28 sm:h-40 sm:w-40',
  fill: 'h-full w-full',
};

export default function CombatantPortrait({ entry, hero, name, size = 'md', concealed = false }) {
  const isFill = size === 'fill';
  const hasMonsterArtwork = entry.kind === 'npc' && !concealed && getMonsterArtwork(name);

  if (hasMonsterArtwork) {
    return <MonsterPortrait name={name} size={size} />;
  }

  const frame = isFill
    ? 'h-full w-full'
    : `rounded-lg border border-accent-gold/35 bg-surface-2 ${PORTRAIT_SIZE_CLASSES[size] || PORTRAIT_SIZE_CLASSES.md}`;

  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden text-accent-gold ${frame}`}
    >
      {entry.kind === 'hero' && hero?.portrait ? (
        <img src={hero.portrait} alt="" loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <Icon
          name={entry.kind === 'npc' ? 'swords' : 'person'}
          size={isFill ? 64 : size === 'lg' || size === 'xl' ? 28 : 20}
        />
      )}
      {entry.kind === 'hero' && !concealed && <ClassFrame hero={hero} />}
    </span>
  );
}
