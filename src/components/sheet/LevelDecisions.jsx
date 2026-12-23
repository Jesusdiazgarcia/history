import AppSelect from '../AppSelect';

function ChoiceGroup({ title, help, needed, options, selected, existing, onToggle }) {
  if (!needed) return null;
  const selectedSet = new Set(selected);
  const limitReached = selected.length >= needed;
  const countOf = (value) => selected.filter((item) => item === value).length;

  return (
    <fieldset className="min-w-0">
      <legend className="mb-xs font-semibold text-text-primary">{title}</legend>
      {help && <p className="mb-xs text-body-sm text-text-secondary">{help}</p>}
      {existing?.length > 0 && (
        <p className="mb-xs text-label-sm text-text-secondary">Ya elegidos: {existing.join(', ')}</p>
      )}
      <p className="mb-xs text-label-sm text-accent-gold" aria-live="polite">
        Elegidos {selected.length}/{needed}
      </p>
      <div className="grid gap-xs sm:grid-cols-2">
        {options.map((option) => {
          const active = selectedSet.has(option.value);
          const repeatable = Boolean(option.repeatable);
          const count = repeatable ? countOf(option.value) : 0;
          const disabled = option.disabled || (repeatable ? limitReached : (!active && limitReached));
          return (
            <div key={option.value} className="flex min-w-0 gap-xs">
              <button type="button" disabled={disabled}
                aria-pressed={active} aria-label={title + ': ' + option.label}
                onClick={() => onToggle(option.value, repeatable ? 1 : (active ? -1 : 1), repeatable)}
                className="level-option flex flex-1 min-h-11 min-w-0 flex-col items-start gap-0.5 p-sm text-left disabled:cursor-not-allowed">
                <strong className="text-body-sm">{option.label}{repeatable && count > 0 ? ' (' + count + ')' : ''}</strong>
                {option.desc && <span className="text-label-sm font-normal text-text-secondary">{option.desc}</span>}
              </button>
              {repeatable && count > 0 && (
                <button type="button" aria-label={title + ': quitar ' + option.label}
                  onClick={() => onToggle(option.value, -1, true)}
                  className="level-option inline-flex min-h-11 min-w-11 items-center justify-center px-sm text-title-md">−</button>
              )}
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}

function FeatureChoice({ feature, value, onChange }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-xs font-semibold text-text-primary">{feature.title}</legend>
      <p className="mb-xs text-body-sm text-text-secondary">{feature.help}</p>
      <div className="grid gap-xs sm:grid-cols-2">
        {feature.options.map((option) => (
          <button key={option.value} type="button" aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
            className="level-option flex w-full min-h-11 min-w-0 flex-col items-start gap-0.5 p-sm text-left">
            <strong className="text-body-sm">{option.label}</strong>
            {option.desc && <span className="text-label-sm font-normal text-text-secondary">{option.desc}</span>}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function ReplacementChoice({ replacement, onChange }) {
  const { title, help, fromLabel, toLabel, fromOptions, toOptions, from, to } = replacement;
  const selectedTo = toOptions.find((option) => String(option.value) === String(to));
  return (
    <fieldset className="min-w-0 rounded-lg border border-outline/35 p-sm">
      <legend className="mb-xs font-semibold text-text-primary">{title} <span className="font-normal text-text-secondary">(opcional)</span></legend>
      <p className="mb-xs text-body-sm text-text-secondary">{help}</p>
      <div className="grid gap-xs sm:grid-cols-2">
        <div className="min-w-0">
          <span className="mb-xxs block text-label-sm text-text-secondary">{fromLabel}</span>
          <AppSelect ariaLabel={title + ': ' + fromLabel} value={from || ''}
            options={[{ value: '', label: 'No sustituir' }, ...fromOptions]}
            onChange={(nextFrom) => onChange({ from: String(nextFrom || ''), to: '' })} />
        </div>
        <div className="min-w-0">
          <span className="mb-xxs block text-label-sm text-text-secondary">{toLabel}</span>
          <AppSelect ariaLabel={title + ': ' + toLabel} value={to || ''} disabled={!from || !toOptions.length}
            options={[{ value: '', label: from ? 'Elegir reemplazo' : 'Elige primero qué quitas' }, ...toOptions]}
            onChange={(nextTo) => onChange({ from: String(from || ''), to: String(nextTo || '') })} />
        </div>
      </div>
      {selectedTo?.desc && <p className="mt-xs text-label-sm text-text-secondary">{selectedTo.desc}</p>}
    </fieldset>
  );
}

export default function LevelDecisions({ decisions, form, setForm }) {
  const replacements = decisions?.replacements || [];
  if (!decisions || (!decisions.hasChoices && !replacements.length)) return null;
  const toggle = (field, value, needed, options, delta = 1, repeatable = false) => setForm((previous) => {
    const current = Array.isArray(previous[field]) ? previous[field] : [];
    if (delta < 0) {
      const index = repeatable ? current.lastIndexOf(value) : current.indexOf(value);
      let next = index < 0 ? current : [...current.slice(0, index), ...current.slice(index + 1)];
      if (field === 'invocations') {
        const existing = decisions.existing?.invocations || [];
        let changed = true;
        while (changed) {
          changed = false;
          const combined = new Set([...existing, ...next]);
          const remove = new Set(options
            .filter((option) => next.includes(option.value) &&
              (option.requires || []).some((required) => !combined.has(required)))
            .map((option) => option.value));
          if (remove.size) {
            next = next.filter((item) => !remove.has(item));
            changed = true;
          }
        }
      }
      return { ...previous, [field]: next, ...(field === 'fightingStyles' ? { cantrips: [] } : {}) };
    }
    if (current.length >= needed) return previous;
    return { ...previous, [field]: [...current, value], ...(field === 'fightingStyles' ? { cantrips: [] } : {}) };
  });
  const groups = decisions.groups.filter((group) => group.needed > 0);
  const cantrips = decisions.spells?.cantrips?.needed > 0 ? decisions.spells.cantrips : null;
  const spells = decisions.spells?.spells?.needed > 0 ? decisions.spells.spells : null;
  const mandatory = Boolean(decisions.hasChoices);

  return (
    <section className="min-w-0 rounded-lg border border-accent-gold/35 bg-surface-2/40 p-sm"
      aria-label="Decisiones de clase obligatorias">
      {mandatory && (
        <>
          <h3 className="epic-heading text-title-md text-accent-gold">Decisiones de clase</h3>
          <p className="mb-sm mt-xs text-body-sm text-text-secondary">
            Completa estas elecciones para confirmar la subida. Ninguna opción se elige por ti.
          </p>
          <div className="grid min-w-0 gap-md">
            {groups.map((group) => (
              <ChoiceGroup key={group.id} title={group.title} help={group.help}
                needed={group.needed} options={group.options} selected={group.selected}
                existing={group.existing}
                onToggle={(value, delta, repeatable) => toggle(group.field, value, group.needed, group.options, delta, repeatable)} />
            ))}
            {decisions.features.map((feature) => (
              <FeatureChoice key={feature.key} feature={feature}
                value={form.classFeatureChoices?.[feature.key] || ''}
                onChange={(value) => setForm((previous) => ({
                  ...previous,
                  classFeatureChoices: { ...(previous.classFeatureChoices || {}), [feature.key]: value },
                }))} />
            ))}
            {cantrips && (
              <ChoiceGroup title={cantrips.title} help={cantrips.help}
                needed={cantrips.needed} options={cantrips.options} selected={cantrips.selected}
                existing={cantrips.existing}
                onToggle={(value, delta) => toggle('cantrips', value, cantrips.needed, cantrips.options, delta)} />
            )}
            {spells && (
              <ChoiceGroup title={spells.title} help={spells.help}
                needed={spells.needed} options={spells.options} selected={spells.selected}
                existing={spells.existing}
                onToggle={(value, delta) => toggle('spells', value, spells.needed, spells.options, delta)} />
            )}
          </div>
        </>
      )}
      {replacements.length > 0 && (
        <div className={mandatory ? 'mt-md border-t border-outline/30 pt-md' : ''}>
          {mandatory
            ? <h4 className="epic-heading text-title-md text-accent-gold">Sustituciones opcionales</h4>
            : <h3 className="epic-heading text-title-md text-accent-gold">Sustituciones opcionales</h3>}
          <p className="mb-sm mt-xs text-body-sm text-text-secondary">
            Puedes cambiar estas elecciones o dejarlas como están. Ninguna opción se elige por ti.
          </p>
          <div className="grid min-w-0 gap-md">
            {replacements.map((replacement) => (
              <ReplacementChoice key={replacement.id} replacement={replacement}
                onChange={(next) => setForm((previous) => ({
                  ...previous,
                  replacements: { ...(previous.replacements || {}), [replacement.id]: next },
                }))} />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
