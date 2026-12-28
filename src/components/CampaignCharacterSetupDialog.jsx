import { useEffect, useMemo, useRef, useState } from 'react';
import AppSelect from './AppSelect';
import Icon from './Icon';

export default function CampaignCharacterSetupDialog({
  open,
  campaignName,
  characters = [],
  ready = true,
  statusMessage = '',
  onCreate,
  onUse,
  onImportCode,
  onImportFile,
  onLater,
}) {
  const [selectedKey, setSelectedKey] = useState('');
  const createRef = useRef(null);
  const options = useMemo(() => characters.map(({ key, character, campaignName: sourceName }) => ({
    value: key,
    label: `${character.name} · ${character.classLine || `Nivel ${character.level}`}`,
    description: sourceName ? `Guardado en ${sourceName}` : undefined,
  })), [characters]);

  useEffect(() => {
    if (!open) return;
    createRef.current?.focus();
  }, [open]);

  if (!open) return null;
  const selected = characters.find(({ key }) => key === selectedKey) || characters[0];

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center overflow-y-auto bg-canvas/80 p-sm backdrop-blur-sm sm:p-lg"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onLater(); }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="campaign-character-setup-title"
        aria-describedby="campaign-character-setup-description"
        onKeyDown={(event) => { if (event.key === 'Escape') onLater(); }}
        className="modal-enter flex max-h-[calc(100dvh-2rem)] w-full max-w-[36rem] flex-col gap-md overflow-y-auto rounded-xl border border-accent-gold/45 bg-surface-1 p-md shadow-2xl sm:p-lg"
      >
        <div className="flex items-start gap-sm">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-accent-gold/35 bg-accent-gold/10 text-accent-gold">
            <Icon name="person_add" size={21} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="campaign-character-setup-title" className="epic-heading text-title-lg text-accent-gold">
              Elige tu personaje
            </h2>
            <p id="campaign-character-setup-description" className="mt-xs text-body-sm text-text-secondary">
              Ya entraste a {campaignName ? `«${campaignName}»` : 'la campaña'}. Puedes crear una ficha o llevar una copia de otra campaña.
            </p>
          </div>
          <button type="button" onClick={onLater} aria-label="Cerrar y elegir después"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded border-subtle bg-surface-2 text-text-secondary hover:text-text-primary">
            <Icon name="close" size={18} />
          </button>
        </div>

        {statusMessage && <p role="status" className="rounded border border-semantic-warning/35 bg-semantic-warning/5 p-sm text-label-sm text-text-secondary">{statusMessage}</p>}

        <button type="button" ref={createRef} onClick={onCreate} disabled={!ready}
          className="flex min-h-14 items-center gap-sm rounded-lg border border-accent-gold/45 bg-accent-gold/10 px-md text-left text-text-primary hover:bg-accent-gold/15 disabled:cursor-wait disabled:opacity-60">
          <Icon name="person_add" size={20} className="text-accent-gold" />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Crear un personaje nuevo</span>
            <span className="block text-label-sm text-text-secondary">Se guardará directamente en esta campaña.</span>
          </span>
          <Icon name="arrow_forward" size={18} className="text-accent-gold" />
        </button>

        <div className="grid gap-sm rounded-lg border-subtle bg-surface-2/60 p-sm sm:p-md">
          <div className="flex items-start gap-xs">
            <Icon name="groups" size={19} className="mt-0.5 text-accent-gold" />
            <div>
              <h3 className="text-label-lg font-semibold text-text-primary">Usar una ficha que ya tienes</h3>
              <p className="mt-1 text-label-sm text-text-secondary">Se copia aquí; la ficha original de tus campañas locales no cambia.</p>
            </div>
          </div>
          {options.length ? (
            <>
              <AppSelect value={selected?.key || ''} ariaLabel="Personaje de tus campañas locales" options={options} onChange={setSelectedKey} />
              {selected && <div className="flex items-center justify-between gap-sm rounded bg-surface-1 px-sm py-xs text-label-sm text-text-secondary">
                <span className="truncate">{selected.character.classLine || 'Aventurero'} · Nivel {selected.character.level}</span>
                <span className="shrink-0">CA {selected.character.ac} · {selected.character.hp?.current}/{selected.character.hp?.max} PG</span>
              </div>}
              <button type="button" onClick={() => selected && onUse(selected.character)} disabled={!ready || !selected}
                className="min-h-11 rounded bg-accent-gold px-md text-label-sm font-semibold text-on-accent-gold hover:brightness-110 disabled:opacity-50">
                Añadir copia a la campaña
              </button>
            </>
          ) : (
            <p className="rounded bg-surface-1 p-sm text-label-sm text-text-secondary">No encontramos fichas en tus campañas locales. Puedes importar un archivo o un código, o crear una ficha nueva.</p>
          )}
          <div className="flex flex-wrap gap-xs border-t border-outline/20 pt-xs">
            <button type="button" onClick={onImportCode} disabled={!ready} className="min-h-11 px-xs text-label-sm font-semibold text-accent-gold disabled:opacity-50">Importar código</button>
            <button type="button" onClick={onImportFile} disabled={!ready} className="min-h-11 px-xs text-label-sm font-semibold text-accent-gold disabled:opacity-50">Importar archivo</button>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-xs sm:flex-row sm:justify-end">
          <button type="button" onClick={onLater} className="min-h-11 rounded px-md text-label-sm text-text-secondary hover:text-text-primary">Ahora no</button>
        </div>
      </section>
    </div>
  );
}
