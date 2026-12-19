import { useGame } from '../../context/GameContext';
import { focusByClass } from '../../utils/guide';
import Icon from '../Icon';
import { ATTRS, CLASSES, FEATS, SUBCLASSES } from '../../data/dndData';
import { mod, signed } from '../../utils/character';
import { levelHitPoints } from '../../utils/progression';

export default function LevelUpModal({
  abilities,
  open,
  onClose,
  onConfirm,
  char,
  nextLvl,
  nextClassLevel,
  className,
  isAsiLevel,
  hitDieSides,
  form,
  setForm,
  onRollHitDie,
}) {
  const { guideLevel } = useGame();
  if (!open) return null;

  const activeDieSides = form.multiclass
    ? CLASSES.find((c) => c.name === form.multiClassName)?.die || hitDieSides
    : hitDieSides;

  const conMod = mod(char.stats.con);
  const featId = isAsiLevel && form.asiMode === 'feat' ? form.featId : null;
  const showSubclass = nextClassLevel === 3 && Boolean(SUBCLASSES[className]);
  const focus = focusByClass[form.multiclass ? form.multiClassName : className];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="levelup-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-sm bg-canvas/80 backdrop-blur-md sm:p-lg"
    >
      <div className="bg-surface-1 border-ornate rounded-lg p-sm sm:p-lg w-full max-w-[29rem] max-h-[calc(100dvh-2rem)] overflow-y-auto shadow-2xl">
        <div className="flex items-center justify-between border-b border-outline/40 pb-md mb-md">
          <h2 id="levelup-modal-title" className="epic-heading text-headline-lg text-accent-gold">
            Subir a Nivel {nextLvl}
          </h2>
          <button
            onClick={onClose}
            aria-label="Cerrar asistente de nivel"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded text-text-secondary hover:text-accent-gold"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        <form onSubmit={onConfirm} className="flex flex-col gap-md">
          {guideLevel!=='advanced' && <aside className="rounded border border-accent-gold/30 p-sm text-body-sm text-text-secondary">
            {focus && <p>Para {form.multiclass ? form.multiClassName : className}, considera priorizar {focus}.</p>}
            {guideLevel==='beginner' && <p>El valor fijo asegura una ganancia predecible de PG. Si eliges tirar, usarás un d{activeDieSides} con tu modificador de Constitución ({signed(conMod)}).</p>}
            {showSubclass && !form.multiclass && <p>Elige una subclase según cómo quieras participar en los encuentros.</p>}
            {isAsiLevel && !form.multiclass && <p>Subir un atributo impar al siguiente número par aumenta su modificador en uno.</p>}
          </aside>}
          <div className="flex flex-col gap-xs">
            <label className="inline-flex items-center gap-xs text-body-sm text-text-primary">
              <input
                type="checkbox"
                checked={form.multiclass}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    multiclass: e.target.checked,
                    rolledDie: null,
                    subclass: '',
                  }))
                }
              />
              <span>Subir en otra clase (Multiclase)</span>
            </label>
            {form.multiclass && (
              <select
                value={form.multiClassName}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    multiClassName: e.target.value,
                    rolledDie: null,
                    subclass: '',
                  }))
                }
                className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
              >
                {CLASSES.map((cls) => (
                  <option key={cls.name} value={cls.name}>
                    {cls.name} (d{cls.die})
                  </option>
                ))}
              </select>
            )}
            {showSubclass && (
              <div className="flex flex-col gap-xs pt-xs">
                <span className="text-label-sm text-accent-gold uppercase">
                  Subclase ({className})
                </span>
                <select
                  value={form.subclass || SUBCLASSES[className][0]}
                  onChange={(e) => setForm((f) => ({ ...f, subclass: e.target.value }))}
                  className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
                >
                  {SUBCLASSES[className].map((sc) => (
                    <option key={sc} value={sc}>
                      {sc}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {!!abilities.length && (
            <div className="text-body-sm text-text-secondary" aria-live="polite">
              <p className="font-semibold text-accent-gold">{className} · Nivel {nextClassLevel}</p>
              {abilities.map(([title]) => title).join(' · ')}
            </div>
          )}
          <div className="flex flex-col gap-xs">
            <span className="text-label-sm text-text-secondary uppercase">
              Puntos de Golpe (1d{activeDieSides} {signed(conMod)} CON)
            </span>
            <div className="grid grid-cols-2 gap-sm">
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, hpMode: 'avg' }))}
                className={`p-sm rounded border text-left text-body-sm ${
                  form.hpMode === 'avg'
                    ? 'bg-accent-gold/15 border-accent-gold text-text-primary'
                    : 'bg-surface-2 border-subtle text-text-secondary'
                }`}
              >
                <strong className="block text-accent-gold">Valor fijo</strong>
                +{levelHitPoints(char, Math.floor(activeDieSides / 2) + 1, featId)} PG
              </button>
              <button
                type="button"
                onClick={async () => {
                  const rolledDie = await onRollHitDie(activeDieSides);
                  if (rolledDie === null) return;
                  setForm((f) => ({ ...f, hpMode: 'roll', rolledDie }));
                }}
                className={`p-sm rounded border text-left text-body-sm ${
                  form.hpMode === 'roll'
                    ? 'bg-accent-gold/15 border-accent-gold text-text-primary'
                    : 'bg-surface-2 border-subtle text-text-secondary'
                }`}
              >
                <strong className="block text-accent-gold">Tirar d{activeDieSides}</strong>
                {form.rolledDie
                  ? `Dado: ${form.rolledDie} (+${levelHitPoints(char, form.rolledDie, featId)} PG)`
                  : 'Tira ahora para usar el resultado'}
              </button>
            </div>
          </div>

          {isAsiLevel && (
            <div className="flex flex-col gap-xs pt-sm border-t border-outline/30">
              <span className="text-label-sm text-accent-gold uppercase">
                Mejora de Característica o Dote ({className} {nextClassLevel})
              </span>
              <div className="grid grid-cols-4 gap-xs">
                {[
                  ['+2', '+2 uno'],
                  ['+1+1', '+1 dos'],
                  ['feat', 'Dote'],
                  ['none', 'Omitir'],
                ].map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, asiMode: val }))}
                    className={`py-xs px-xs rounded border text-label-sm font-semibold ${
                      form.asiMode === val
                        ? 'bg-accent-gold text-on-accent-gold border-accent-gold'
                        : 'bg-surface-2 border-subtle text-text-secondary'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {(form.asiMode === '+2' || form.asiMode === '+1+1') && (
                <div className="grid grid-cols-2 gap-sm mt-xs">
                  <select
                    value={form.attr1}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        attr1: e.target.value,
                        attr2: f.attr2 === e.target.value
                          ? ATTRS.find((attribute) => attribute.key !== e.target.value)?.key || 'con'
                          : f.attr2,
                      }))
                    }
                    className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
                  >
                    {ATTRS.map((a) => (
                      <option key={a.key} value={a.key}>
                        {a.label} ({char.stats[a.key]})
                      </option>
                    ))}
                  </select>
                  {form.asiMode === '+1+1' && (
                    <select
                      value={form.attr2}
                      onChange={(e) => setForm((f) => ({ ...f, attr2: e.target.value }))}
                      className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
                    >
                      {ATTRS.filter((a) => a.key !== form.attr1).map((a) => (
                        <option key={a.key} value={a.key}>
                          {a.label} ({char.stats[a.key]})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
              {form.asiMode === 'feat' && (
                <div className="flex flex-col gap-xs mt-xs">
                  <select
                    value={form.featId || FEATS[0].id}
                    onChange={(e) => setForm((f) => ({ ...f, featId: e.target.value }))}
                    className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
                  >
                    {FEATS.map((ft) => (
                      <option key={ft.id} value={ft.id}>
                        {ft.name}
                      </option>
                    ))}
                  </select>
                  <p className="text-label-sm text-text-secondary">
                    {(FEATS.find((ft) => ft.id === (form.featId || FEATS[0].id)) || FEATS[0]).desc}
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col-reverse gap-sm pt-sm border-t border-outline/40 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 rounded bg-surface-2 px-md text-label-lg text-text-secondary hover:text-text-primary"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="min-h-11 rounded bg-semantic-hp px-lg text-label-lg font-semibold text-on-semantic-hp hover:brightness-110"
            >
              Confirmar Nivel {nextLvl}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
