import { useEffect, useRef } from 'react';
import { useGame } from '../../context/GameContext';
import { focusByClass } from '../../utils/guide';
import Icon from '../Icon';
import AppSelect from '../AppSelect';
import FeatPicker from './FeatPicker';
import FeatChoicePicker from './FeatChoicePicker';
import SubclassOptions from './SubclassOptions';
import LevelDecisions from './LevelDecisions';
import { ATTRS, CLASSES } from '../../data/dndData';
import { mod, signed } from '../../utils/character';
import { levelChanges } from '../../utils/progression';
import { levelForm } from '../../utils/levelUp';
import './Progression.css';

function Improvement({ char, form, setForm, feats }) {
  const change = patch => setForm(f => ({ ...f, ...patch }));
  const selectMode = asiMode => {
    const { attr1, attr2 } = levelForm(char, form.name);
    change({ asiMode, attr1, attr2, featId: '', featAbility: '', featSkills: [], featTools: [],
      featExpertise: '', featSpells: [], featElement: '', featWeapons: [] });
  };
  const points = form.asiMode === '+2' ? 2 : 1;
  const options = ATTRS.filter(a => Number(char.stats[a.key]) + points <= 20)
    .map(({ key, label }) => ({ value: key, label: label + ' ' + char.stats[key] + ' → ' + (Number(char.stats[key]) + points) }));
  const split = form.asiMode === '+1+1';
  const modes = [
    ['+2', '+2 a uno', !ATTRS.some(a => char.stats[a.key] <= 18)],
    ['+1+1', '+1 a dos', ATTRS.filter(a => char.stats[a.key] < 20).length < 2],
    ['feat', 'Dote', !feats.length],
    ['none', 'Omitir'],
  ];

  return (
    <fieldset className="min-w-0">
      <legend className="mb-xs font-semibold text-text-primary">Mejora de característica o dote</legend>
      <div className="grid grid-cols-2 gap-xs sm:grid-cols-4">
        {modes.map(([mode, label, disabled]) => (
          <button key={mode} type="button" className="level-option" disabled={disabled}
            aria-pressed={form.asiMode === mode}
            onClick={() => selectMode(mode)}>
            {label}
          </button>
        ))}
      </div>
      {(points === 2 || split) && (
        <div className="mt-xs grid grid-cols-2 gap-xs">
          <AppSelect value={form.attr1} ariaLabel="Primera característica" options={options}
            className={split ? '' : 'col-span-2'}
            onChange={attr1 => change({ attr1, attr2: attr1 === form.attr2 ? form.attr1 : form.attr2 })} />
          {split && <AppSelect value={form.attr2} ariaLabel="Segunda característica"
            options={options.filter(opt => opt.value !== form.attr1)} onChange={attr2 => change({ attr2 })} />}
        </div>
      )}
      {form.asiMode === 'feat' && <FeatPicker feats={feats} value={form.featId}
        ability={form.featAbility}
        stats={char.stats}
        onChange={featId => change({ featId, featAbility: '', featSkills: [], featTools: [], featExpertise: '',
          featSpells: [], featElement: '', featWeapons: [] })}
        onAbilityChange={featAbility => change({ featAbility })} />}
      {form.asiMode === 'feat' && <FeatChoicePicker featId={form.featId} char={char} form={form} setForm={setForm} />}
      {form.asiMode === 'none' && <p className="mt-xs text-accent-gold">Subirás sin aplicar esta mejora.</p>}
    </fieldset>
  );
}

export default function LevelUpModal({ preview, onClose, onConfirm, char, form, setForm, onRollHitDie }) {
  const { guideLevel } = useGame();
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  const { choices, choice, promotion, after, subclasses, asi, feats, fixedGain, gain, conBonus, error, decisions } = preview;
  const { className, classLevel, die, abilities } = promotion || {};
  const art = CLASSES.find(c => c.name === className)?.art;
  const changes = after ? levelChanges(char, after, ATTRS) : [];
  const focus = focusByClass[className];
  const roll = async () => {
    const rolledDie = await onRollHitDie(die);
    if (rolledDie !== null) setForm(f => f === form ? { ...f, hpMode: 'roll', rolledDie } : f);
  };

  return (
    <dialog ref={dialog} className="level-picker" aria-labelledby="levelup-modal-title"
      onCancel={onClose} onKeyDownCapture={event => {
        if (event.key === 'Escape' && event.target.closest('details[open]')) event.preventDefault();
      }}>
      <form onSubmit={onConfirm}>
        <header className="level-hero">
          <button type="button" onClick={onClose} aria-label="Cerrar asistente de nivel" className="level-close">
            <Icon name="close" size={20} />
          </button>
          {art && <img className="level-portrait" src={art} alt="" />}
          <div className="min-w-0">
            <h2 id="levelup-modal-title" className="epic-heading text-headline-lg text-accent-gold">
              Subir a nivel {Number(char.level) + 1}
            </h2>
            <p className="text-label-sm text-text-secondary">{char.name}, {char.shortClass || char.classLine}</p>
            <p className="level-step" aria-hidden="true">
              <span>{Number(char.level)}</span><i /><strong>{Number(char.level) + 1}</strong>
            </p>
          </div>
        </header>

        {choice && <div className="level-picker-body">
          <section>
            <h3 className="mb-xs font-semibold">Clase que sube de nivel</h3>
            <AppSelect ariaLabel="Clase que sube de nivel" value={className}
              onChange={name => { if (name !== className) setForm(levelForm(char, name)); }}
              options={choices.map(c => ({
                value: c.name,
                label: c.level ? c.name + ' · ' + c.level + ' → ' + (c.level + 1)
                  : c.name + ' · Multiclase' + (c.blocked ? ' · Faltan requisitos' : ''),
              }))} />
            {choice.level === 0 ? (
              <div className="mt-xs text-text-secondary">
                <p>Empezarás en {className} 1 y conservarás tus otras clases.</p>
                {choice.requirements.map(req => (
                  <p key={req.text} className={req.met ? 'text-semantic-hp' : 'text-accent-gold'}>
                    {req.met ? 'Cumples' : 'Falta llegar a 13'} · {req.text}
                  </p>
                ))}
              </div>
            ) : <p className="mt-xs text-text-secondary">Para hacer multiclase, elige una clase nueva en la lista.</p>}
          </section>

          {subclasses && <SubclassOptions name={className} value={form.subclass}
            onChange={subclass => setForm(f => ({ ...f, subclass,
              fightingStyles: [], maneuvers: [], invocations: [], metamagic: [], expertise: [],
              classFeatureChoices: {}, cantrips: [], spells: [], tomeCantrips: [], tomeRituals: [], replacements: {} }))} />}

          {asi && <Improvement char={char} form={form} setForm={setForm} feats={feats} />}

          <LevelDecisions decisions={decisions} form={form} setForm={setForm} />

          <section aria-live="polite" className="level-unlocks">
            <h3 className="epic-heading text-title-md text-accent-gold">
              {choice.blocked ? 'Vista previa' : 'Desbloqueas'} · {className} {classLevel}
            </h3>
            {abilities.filter(([title]) => !subclasses || title !== 'Subclase de ' + className).map(([title, desc]) => (
              <div key={title} className="promotion-row">
                <Icon name="auto_awesome" size={18} />
                <div><strong>{title}</strong><p>{desc}</p></div>
              </div>
            ))}
            {changes.map(([icon, title, desc]) => (
              <div key={title} className="promotion-row">
                <Icon name={icon} size={18} />
                <div><strong>{title}</strong><p>{desc}</p></div>
              </div>
            ))}
            {!abilities.length && !changes.length && <p className="mt-xs text-text-secondary">
              {asi && !form.asiMode ? 'Elige una mejora para ver su efecto.' : 'Este nivel aumenta tus PG y tus dados de golpe.'}
            </p>}
            {guideLevel !== 'advanced' && asi && focus &&
              <p className="mt-xs text-text-secondary">Para {className}, considera priorizar {focus}.</p>}
          </section>

          {!choice.blocked && <section>
            <h3 className="mb-xs font-semibold">Puntos de golpe · d{die} {signed(mod(char.stats.con))} CON</h3>
            <div className="grid grid-cols-2 gap-sm">
              <button type="button" className="level-option" aria-pressed={form.hpMode === 'avg'}
                onClick={() => setForm(f => ({ ...f, hpMode: 'avg' }))}>
                Valor fijo <strong className="block">+{fixedGain} PG</strong>
              </button>
              <button type="button" className="level-option" onClick={roll} aria-pressed={form.hpMode === 'roll'}>
                Tirar d{die}
                <strong className="block">{form.hpMode === 'roll' ? 'Salió ' + form.rolledDie + ' · +' + gain + ' PG' : 'Usar tirada'}</strong>
              </button>
            </div>
            {preview.scales > 0 && <p className="mt-xs text-semantic-hp">Incluye +{preview.scales} PG por Linaje Dracónido.</p>}
            {conBonus > 0 && <p className="mt-xs text-semantic-hp">Incluye +{conBonus} PG por mejorar Constitución en tus {after.level} niveles.</p>}
            <div className="mt-xs flex flex-wrap justify-between gap-x-sm text-text-secondary">
              <span>PG máximos {char.hp.max} → {after.hp.max}</span>
              <span>Dados de golpe {after.hitDice}</span>
            </div>
          </section>}
        </div>}

        <footer className="border-t border-outline/40 p-sm sm:px-lg">
          {error && <p role="status" className="mb-xs text-accent-gold">{error}</p>}
          <div className="flex items-center gap-sm">
            <button type="button" onClick={onClose} className="min-h-11 rounded px-sm text-text-secondary hover:text-text-primary">
              Cancelar
            </button>
            <button type="submit" disabled={!preview.next}
              className="min-h-11 flex-1 rounded bg-semantic-hp px-sm font-semibold text-on-semantic-hp enabled:hover:brightness-110 disabled:opacity-50">
              {choice ? 'Confirmar ' + className + ' ' + classLevel : 'Confirmar nivel'}
            </button>
          </div>
        </footer>
      </form>
    </dialog>
  );
}
