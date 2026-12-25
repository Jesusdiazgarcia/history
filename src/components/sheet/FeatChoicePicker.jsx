import { SKILLS } from '../../data/skills';
import { SPELLS } from '../../data/dndData';
import { ELEMENTAL_DAMAGE_TYPES, TOOL_PROFICIENCIES, WEAPON_MASTERY_OPTIONS } from '../../data/featChoices';

const choiceClass = 'flex min-h-11 items-center gap-xs rounded border border-outline/35 bg-surface-1 px-sm text-left text-label-sm text-text-primary hover:border-accent-gold/60';

function MultiChoice({ title, help, options, values, max, onChange }) {
  const selected = new Set(values || []);
  return (
    <fieldset className="mt-sm rounded-lg border border-outline/35 p-sm">
      <legend className="px-xs font-semibold text-accent-gold">{title} · {selected.size}/{max}</legend>
      <p className="mb-xs text-label-sm text-text-secondary">{help}</p>
      <div className="grid grid-cols-1 gap-xxs sm:grid-cols-2">
        {options.map(option => {
          const value = typeof option === 'string' ? option : option.value;
          const label = typeof option === 'string' ? option : option.label;
          const checked = selected.has(value);
          const disabled = !checked && selected.size >= max;
          return <label key={value} className={`${choiceClass} ${disabled ? 'opacity-50' : ''}`}>
            <input type="checkbox" checked={checked} disabled={disabled}
              onChange={() => onChange(checked ? values.filter(item => item !== value) : [...values, value])} />
            <span>{label}</span>
          </label>;
        })}
      </div>
    </fieldset>
  );
}

function spellOptions(featId) {
  if (featId === 'tocado-hadas') return SPELLS.filter(spell => spell.level === 1 &&
    ['Adivinación', 'Encantamiento'].includes(spell.school));
  if (featId === 'tocado-sombras') return SPELLS.filter(spell => spell.level === 1 &&
    ['Ilusión', 'Nigromancia'].includes(spell.school));
  return SPELLS.filter(spell => spell.ritual && spell.level === 1);
}

export default function FeatChoicePicker({ featId, char, form, setForm }) {
  const change = patch => setForm(current => ({ ...current, ...patch }));
  const skillOptions = SKILLS.filter(skill => !Number(char.skills?.[skill.key]));
  const selectedTools = new Set(char.toolProficiencies || []);
  const featIds = {
    diestro: true,
    'habilidoso-general': true,
    'experto-habilidades': true,
    'adepto-elemental': true,
    'tocado-hadas': true,
    'tocado-sombras': true,
    'lanzador-rituales': true,
    'maestro-armas': true,
    observador: true,
  };
  if (!featIds[featId]) return null;

  return (
    <section aria-label={`Elecciones para ${featId}`} className="mt-sm rounded-lg border border-accent-gold/35 bg-surface-2 p-sm">
      {['diestro', 'habilidoso-general'].includes(featId) && <MultiChoice title="Competencias de Habilidoso"
        help="Elige tres habilidades o herramientas distintas. Las competencias que ya tienes no se pueden repetir."
        options={[
          ...skillOptions.map(skill => ({ value: `skill:${skill.key}`, label: skill.name })),
          ...TOOL_PROFICIENCIES.filter(tool => !selectedTools.has(tool)).map(tool => ({ value: `tool:${tool}`, label: tool })),
        ]}
        values={[...(form.featSkills || []).map(value => `skill:${value}`), ...(form.featTools || []).map(value => `tool:${value}`)]}
        max={3}
        onChange={values => change({
          featSkills: values.filter(value => value.startsWith('skill:')).map(value => value.slice(6)),
          featTools: values.filter(value => value.startsWith('tool:')).map(value => value.slice(5)),
        })} />}

      {featId === 'experto-habilidades' && <>
        <label className="flex flex-col gap-1 text-label-sm text-text-secondary">
          Habilidad para ganar competencia
          <select value={form.featSkills?.[0] || ''} onChange={event => change({ featSkills: [event.target.value].filter(Boolean) })}
            className="min-h-11 rounded border-subtle bg-surface-1 px-sm text-text-primary">
            <option value="">Elige una habilidad</option>
            {skillOptions.map(skill => <option key={skill.key} value={skill.key}>{skill.name}</option>)}
          </select>
        </label>
        <label className="mt-sm flex flex-col gap-1 text-label-sm text-text-secondary">
          Habilidad para ganar pericia
          <select value={form.featExpertise || ''} onChange={event => change({ featExpertise: event.target.value })}
            className="min-h-11 rounded border-subtle bg-surface-1 px-sm text-text-primary">
            <option value="">Elige una habilidad</option>
            {SKILLS.filter(skill => Number(char.skills?.[skill.key]) > 0 || skill.key === form.featSkills?.[0])
              .map(skill => <option key={skill.key} value={skill.key}>{skill.name}</option>)}
          </select>
        </label>
      </>}

      {featId === 'observador' && <label className="flex flex-col gap-1 text-label-sm text-text-secondary">
        Competencia de Observador
        <select value={form.featSkills?.[0] || ''} onChange={event => change({ featSkills: [event.target.value].filter(Boolean) })}
          className="min-h-11 rounded border-subtle bg-surface-1 px-sm text-text-primary">
          <option value="">Elige una habilidad</option>
          {SKILLS.filter(skill => ['percepcion', 'investigación', 'perspicacia'].includes(skill.key) && !Number(char.skills?.[skill.key]))
            .map(skill => <option key={skill.key} value={skill.key}>{skill.name}</option>)}
        </select>
        <span className="text-label-sm text-text-secondary">Además, suma +5 a Percepción e Investigación pasivas.</span>
      </label>}

      {featId === 'adepto-elemental' && <label className="flex flex-col gap-1 text-label-sm text-text-secondary">
        Elemento elegido
        <select value={form.featElement || ''} onChange={event => change({ featElement: event.target.value })}
          className="min-h-11 rounded border-subtle bg-surface-1 px-sm text-text-primary">
          <option value="">Elige un tipo de daño</option>
          {ELEMENTAL_DAMAGE_TYPES.map(element => <option key={element} value={element}>{element}</option>)}
        </select>
      </label>}

      {['tocado-hadas', 'tocado-sombras'].includes(featId) && <MultiChoice
        title="Conjuro de nivel 1" help="Elige un conjuro de la escuela indicada; el conjuro principal de la dote se añade automáticamente."
        options={spellOptions(featId).map(spell => ({ value: spell.id, label: `${spell.name} · ${spell.school}` }))}
        values={form.featSpells || []} max={1} onChange={featSpells => change({ featSpells })} />}

      {featId === 'lanzador-rituales' && <MultiChoice
        title="Conjuros rituales" help="Elige dos conjuros rituales de nivel 1. Cada uno queda preparado y puede lanzarse una vez gratis por descanso largo."
        options={spellOptions(featId).map(spell => ({ value: spell.id, label: `${spell.name} · nivel ${spell.level}` }))}
        values={form.featSpells || []} max={2} onChange={featSpells => change({ featSpells })} />}

      {featId === 'maestro-armas' && <MultiChoice title="Maestrías de arma"
        help="Elige tres armas distintas cuya propiedad de maestría aprenderás."
        options={WEAPON_MASTERY_OPTIONS} values={form.featWeapons || []} max={3}
        onChange={featWeapons => change({ featWeapons })} />}
    </section>
  );
}
