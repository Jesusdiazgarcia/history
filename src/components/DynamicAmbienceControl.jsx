import Icon from './Icon';
import { useGame } from '../context/GameContext';
import { AMBIENCE_MODES, ambienceModeInfo } from '../utils/dynamicAmbience';
import useAutomaticAmbience from './useAutomaticAmbience';

export default function DynamicAmbienceControl() {
  const { campaignState, updateCampaignState, characters, toast } = useGame();
  const selected = campaignState.ambienceMode && AMBIENCE_MODES[campaignState.ambienceMode]
    ? campaignState.ambienceMode
    : 'auto';
  const automatic = useAutomaticAmbience({ ...campaignState, ambienceMode: 'auto' }, characters);
  const resolvedInfo = ambienceModeInfo(selected === 'auto' ? automatic : selected);

  const choose = (mode) => {
    updateCampaignState({ ambienceMode: mode });
    toast(
      mode === 'auto'
        ? `Ambientación automática · ${ambienceModeInfo(automatic).label}`
        : `Ambientación: ${AMBIENCE_MODES[mode].label}`,
      'gold',
    );
  };

  return (
    <section className="flex flex-col gap-sm rounded-lg border-subtle bg-surface-2/60 p-sm">
      <div>
        <h3 className="flex items-center gap-xs text-label-lg font-semibold text-text-primary">
          <Icon name="graphic_eq" size={18} className="text-accent-gold" />
          Ambientación dinámica
        </h3>
        <p className="mt-xs text-label-sm text-text-secondary">
          Modo actual · <strong className="text-accent-gold">{resolvedInfo.label}</strong>.
          {(!campaignState.ambience || campaignState.ambience === 'quiet') && ' Elige un ambiente para escuchar la música.'}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-xs" role="group" aria-label="Modo de ambientación">
        {Object.entries(AMBIENCE_MODES).map(([id, meta]) => (
          <button
            key={id}
            type="button"
            onClick={() => choose(id)}
            aria-pressed={selected === id}
            title={meta.description}
            className={`flex min-h-11 items-center gap-xs rounded border px-sm text-label-sm font-semibold ${
              selected === id
                ? 'border-accent-gold bg-accent-gold/15 text-accent-gold'
                : 'border-outline/30 bg-surface-1 text-text-secondary hover:text-text-primary'
            }`}
          >
            <Icon name={meta.icon} size={16} />
            {meta.label}
          </button>
        ))}
      </div>
      <p className="text-label-sm text-text-muted">{ambienceModeInfo(selected).description}</p>
    </section>
  );
}
