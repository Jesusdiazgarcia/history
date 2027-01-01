import AppSelect from '../../components/AppSelect';
import { ATTRS, SKILLS } from '../../data/dndData';
import { damageTypes } from '../../utils/monsterRules';
import { CONDITIONS } from './combatData';

const abilityKinds = [
  { value: 'action', label: 'Acción' },
  { value: 'reaction', label: 'Reacción' },
  { value: 'passive', label: 'Rasgo pasivo' },
];

export default function MonsterBuilderDetails({ profile = {}, onChange }) {
  const update = (key, value) => onChange({ ...profile, [key]: value });
  const attacks = Array.isArray(profile.attacks) ? profile.attacks : [];
  const abilities = Array.isArray(profile.abilities) ? profile.abilities : [];
  const addAttack = () => update('attacks', [...attacks, {
    id: crypto.randomUUID(), name: 'Ataque adicional', bonus: 0, damage: '1d6',
  }]);
  const addAbility = () => update('abilities', [...abilities, {
    id: crypto.randomUUID(), name: 'Nuevo rasgo', kind: 'passive', note: '',
  }]);
  const editAttack = (id, patch) => update('attacks', attacks.map((attack) =>
    attack.id === id ? { ...attack, ...patch } : attack));
  const editAbility = (id, patch) => update('abilities', abilities.map((ability) =>
    ability.id === id ? { ...ability, ...patch } : ability));

  return <details className="rounded-lg border border-outline/30 bg-surface-2/50 p-sm">
    <summary className="min-h-11 cursor-pointer text-label-lg font-semibold text-accent-gold">
      Perfil avanzado <span className="text-label-sm font-normal text-text-secondary">· ataques, rasgos y pruebas</span>
    </summary>
    <div className="tool-stack pt-sm">
      <p className="text-label-sm text-text-secondary">Opcional. Puedes añadir la criatura con lo básico y completar estos datos antes o durante el combate.</p>

      <details>
        <summary>Ataques y multiataque · {attacks.length}</summary>
        <div className="tool-stack pt-xs">
          <label>Ataques por acción<select value={profile.strikes ?? 1}
            onChange={(event) => update('strikes', Number(event.target.value))}>
            {[1, 2, 3, 4, 5, 6].map((count) => <option key={count} value={count}>{count}</option>)}
          </select></label>
          <p className="text-label-sm text-text-secondary">Cada ataque se elige y se resuelve por separado en el panel del monstruo.</p>
          {attacks.map((attack, index) => <fieldset key={attack.id || index} className="tool-stack rounded border border-outline/30 p-sm">
            <legend className="px-xs text-label-sm text-accent-gold">Ataque {index + 2}</legend>
            <div className="tool-fields">
              <label>Nombre<input maxLength={60} value={attack.name || ''}
                onChange={(event) => editAttack(attack.id, { name: event.target.value })}/></label>
              <label>Impacto<input type="number" min="-20" max="50" value={attack.bonus ?? 0}
                onChange={(event) => editAttack(attack.id, { bonus: Math.max(-20, Math.min(50, Number(event.target.value) || 0)) })}/></label>
              <label>Daño<input maxLength={40} placeholder="2d6+3" value={attack.damage || ''}
                onChange={(event) => editAttack(attack.id, { damage: event.target.value })}/></label>
              <label>Alcance<input maxLength={40} placeholder="1,5 m o 9/36 m" value={attack.range || ''}
                onChange={(event) => editAttack(attack.id, { range: event.target.value })}/></label>
            </div>
            <div className="tool-fields">
              <AppSelect ariaLabel={`Tipo del ataque ${index + 2}`} value={attack.type || ''}
                options={[{ value: '', label: 'Tipo sin indicar' }, 'Cuerpo a cuerpo', 'A distancia', 'Mixto']}
                onChange={(type) => editAttack(attack.id, { type })}/>
              <AppSelect ariaLabel={`Tipo de daño del ataque ${index + 2}`} value={attack.damageType || ''}
                options={[{ value: '', label: 'Daño sin tipo' }, ...damageTypes]}
                onChange={(damageType) => editAttack(attack.id, { damageType })}/>
            </div>
            <button type="button" className="justify-self-start text-label-sm text-semantic-danger"
              onClick={() => update('attacks', attacks.filter((item) => item.id !== attack.id))}>
              Quitar ataque
            </button>
          </fieldset>)}
          <button type="button" onClick={addAttack}>Añadir ataque</button>
        </div>
      </details>

      <details>
        <summary>Rasgos y habilidades · {abilities.length}</summary>
        <div className="tool-stack pt-xs">
          {abilities.map((ability, index) => <fieldset key={ability.id || index} className="tool-stack rounded border border-outline/30 p-sm">
            <legend className="px-xs text-label-sm text-accent-gold">Rasgo {index + 1}</legend>
            <label>Nombre<input maxLength={60} value={ability.name || ''}
              onChange={(event) => editAbility(ability.id, { name: event.target.value })}/></label>
            <AppSelect ariaLabel={`Tipo del rasgo ${index + 1}`} value={ability.kind || 'passive'}
              options={abilityKinds} onChange={(kind) => editAbility(ability.id, { kind })}/>
            <label>Qué hace<input maxLength={240} value={ability.note || ''} placeholder="Describe el efecto o cuándo se activa"
              onChange={(event) => editAbility(ability.id, { note: event.target.value })}/></label>
            {ability.kind !== 'passive' && <>
            <AppSelect ariaLabel={`Efecto del rasgo ${index + 1}`} value={ability.effect || 'narrative'}
              options={[
                { value: 'narrative', label: 'Efecto narrativo · resolver manualmente' },
                { value: 'damage', label: 'Daño directo' },
                { value: 'saveDamage', label: 'Daño con salvación · mitad con éxito' },
                { value: 'heal', label: 'Curar al monstruo' },
                { value: 'condition', label: 'Aplicar condición' },
              ]}
              onChange={(effect) => editAbility(ability.id, { effect })}/>
            {['damage', 'saveDamage', 'heal'].includes(ability.effect) && <div className="tool-fields">
              <label>{ability.effect === 'heal' ? 'Curación' : 'Daño'}<input maxLength={40} value={ability.formula || ''} placeholder="2d6+3"
                onChange={(event) => editAbility(ability.id, { formula: event.target.value })}/></label>
              {ability.effect !== 'heal' && <AppSelect ariaLabel={`Tipo de daño del rasgo ${index + 1}`} value={ability.damageType || ''}
                options={[{ value: '', label: 'Daño sin tipo' }, ...damageTypes]}
                onChange={(damageType) => editAbility(ability.id, { damageType })}/>}
            </div>}
            {ability.effect === 'condition' && <AppSelect ariaLabel={`Condición del rasgo ${index + 1}`} value={ability.condition || ''}
              options={[{ value: '', label: 'Elige una condición' }, ...CONDITIONS]}
              onChange={(condition) => editAbility(ability.id, { condition })}/>}
            </>}
            {ability.kind === 'passive' ? <AppSelect ariaLabel={`Ventaja del rasgo ${index + 1}`} value={ability.skill || ''}
              options={[{ value: '', label: 'Sin ventaja en pruebas' }, ...SKILLS.map((skill) => ({ value: skill.key, label: `Ventaja en ${skill.name}` }))]}
              onChange={(skill) => editAbility(ability.id, { skill })}/>
              : <div className="tool-fields">
                <label>Usos por encuentro<input type="number" min="1" max="99" value={ability.uses ?? ''} placeholder="Sin límite"
                  onChange={(event) => editAbility(ability.id, { uses: event.target.value ? Number(event.target.value) : undefined })}/></label>
                <label>CD<input type="number" min="1" max="40" value={ability.dc ?? ''} placeholder="Sin CD"
                  onChange={(event) => editAbility(ability.id, { dc: event.target.value ? Number(event.target.value) : undefined })}/></label>
                <AppSelect ariaLabel={`Salvación del rasgo ${index + 1}`} value={ability.save || ''}
                  options={[{ value: '', label: 'Sin salvación' }, ...ATTRS.map((attr) => ({ value: attr.key, label: attr.name }))]}
                  onChange={(save) => editAbility(ability.id, { save })}/>
                <AppSelect ariaLabel={`Recarga del rasgo ${index + 1}`} value={ability.recharge || 0}
                  options={[{ value: 0, label: 'Sin recarga' }, ...[2, 3, 4, 5, 6].map((value) => ({ value, label: `Recarga d6 · ${value}+` }))]}
                  onChange={(recharge) => editAbility(ability.id, { recharge: Number(recharge) })}/>
              </div>}
            <button type="button" className="justify-self-start text-label-sm text-semantic-danger"
              onClick={() => update('abilities', abilities.filter((item) => item.id !== ability.id))}>
              Quitar rasgo
            </button>
          </fieldset>)}
          <button type="button" onClick={addAbility}>Añadir rasgo o habilidad</button>
        </div>
      </details>

      <details>
        <summary>Características y competencias</summary>
        <div className="tool-stack pt-xs">
          <div className="tool-fields">
            {ATTRS.map((attr) => <label key={attr.key}>{attr.label}<input type="number" min="1" max="30"
              value={profile.stats?.[attr.key] ?? ''} placeholder="Sin dato"
              onChange={(event) => update('stats', { ...profile.stats, [attr.key]: event.target.value === '' ? undefined : Number(event.target.value) })}/></label>)}
            <label>Competencia<input type="number" min="0" max="20" value={profile.proficiency ?? ''} placeholder="Sin dato"
              onChange={(event) => update('proficiency', event.target.value === '' ? undefined : Number(event.target.value))}/></label>
            <label>Sentidos<input maxLength={160} value={profile.senses || ''} placeholder="Visión en la oscuridad…"
              onChange={(event) => update('senses', event.target.value)}/></label>
          </div>
          <fieldset className="tool-stack">
            <legend className="text-label-sm font-semibold text-text-secondary">Competencias en habilidades</legend>
            <div className="grid grid-cols-2 gap-xs sm:grid-cols-3">
              {SKILLS.map((skill) => <label key={skill.key} className="tool-check">
                <input type="checkbox" checked={!!profile.trained?.[skill.key]}
                  onChange={(event) => update('trained', { ...profile.trained, [skill.key]: event.target.checked })}/>
                {skill.name}
              </label>)}
            </div>
          </fieldset>
          <fieldset className="tool-stack">
            <legend className="text-label-sm font-semibold text-text-secondary">Salvaciones con bonificador manual · opcional</legend>
            <div className="tool-fields">
              {ATTRS.map((attr) => <label key={attr.key}>{attr.label}<input type="number" min="-20" max="50"
                value={profile.saves?.[attr.key] ?? ''} placeholder="Automático"
                onChange={(event) => update('saves', { ...profile.saves, [attr.key]: event.target.value === '' ? undefined : Number(event.target.value) })}/></label>)}
            </div>
          </fieldset>
        </div>
      </details>
    </div>
  </details>;
}
