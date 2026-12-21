import Icon from '../../components/Icon';
import { ClassFrame } from '../../components/GameArt';
import MonsterPortrait from '../../components/MonsterPortrait';
import { getMonsterArtwork } from '../../data/monsterArtwork';
import PortraitStateOverlay from '../../components/PortraitStateOverlay';
import { resolvePortraitStates } from '../../utils/portraitStates';

const PORTRAIT_SIZE_CLASSES = {
  sm: 'h-9 w-9',
  md: 'h-12 w-12',
  lg: 'h-16 w-16',
  xl: 'h-28 w-28 sm:h-40 sm:w-40',
  fill: 'h-full w-full',
};

export default function CombatantPortrait({ entry, hero, name, size = 'md', concealed = false }) {
  const isFill = size === 'fill';
  const portraitStates = concealed ? [] : resolvePortraitStates(hero, entry);
  const artwork = entry.phaseStarted && entry.profile?.form ? entry.profile.form : name;
  const hasMonsterArtwork = entry.kind === 'npc' && !concealed && getMonsterArtwork(artwork);

  const frame = isFill
    ? 'h-full w-full'
    : `rounded-lg border border-accent-gold/35 bg-surface-2 ${PORTRAIT_SIZE_CLASSES[size] || PORTRAIT_SIZE_CLASSES.md}`;

  return (
    <span
      aria-hidden="true"
      className={`portrait-state-host ${portraitStates.map((state) => `has-state-${state.id}`).join(' ')} relative inline-flex shrink-0 items-center justify-center overflow-hidden text-accent-gold ${frame}`}
    >
      {hasMonsterArtwork ? (
        <MonsterPortrait name={artwork} size={size} />
      ) : !concealed && entry.kind === 'hero' && hero?.portrait ? (
        <img src={hero.portrait} alt="" loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <Icon
          name={entry.kind === 'npc' ? 'swords' : 'person'}
          size={isFill ? 64 : size === 'lg' || size === 'xl' ? 28 : 20}
        />
      )}
      <PortraitStateOverlay hero={hero} entry={entry} states={portraitStates} concealed={concealed} />
      {entry.kind === 'hero' && !concealed && <ClassFrame hero={hero} />}
    </span>
  );
}
