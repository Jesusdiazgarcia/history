import Icon from './Icon';
import MechanicHelp from './MechanicHelp';
import { actionProblem } from '../utils/combatGuidance';
import { canAct, remainingAttacks, remainingMovement } from '../utils/turnOptions';
import { effectiveSpeedMeters } from '../utils/character';

const resources = [
  ['actionUsed', 'Acción', 'bolt'],
  ['bonusActionUsed', 'Acción adicional', 'auto_awesome'],
  ['reactionUsed', 'Reacción', 'shield'],
];

function stateFor(hero, entry, used, conditional = false) {
  if (used) return { label: 'Usada', icon: 'check_circle', className: 'text-text-muted border-outline/30 bg-surface-2' };
  if (!canAct(hero, entry)) return { label: 'Bloqueada', icon: 'lock', className: 'text-semantic-warning border-semantic-warning/30 bg-semantic-warning/5' };
  if (conditional) return { label: 'Sin usar', icon: 'radio_button_unchecked', className: 'text-accent-gold border-accent-gold/30 bg-accent-gold/5' };
  return { label: 'Disponible', icon: 'radio_button_unchecked', className: 'text-semantic-hp border-semantic-hp/30 bg-semantic-hp/5' };
}

export default function TurnBudget({ hero, entry, className = '' }) {
  if (!hero || !entry) return null;
  const speed = effectiveSpeedMeters({ ...hero, conditions: [...new Set([...(hero.conditions || []), ...(entry.conditions || [])])] });
  const remaining = remainingMovement(hero, entry);
  const attacks = remainingAttacks(hero, entry);
  const moved = Math.max(0, Number(entry.movedMeters) || 0);
  const canMove = canAct(hero, entry);
  const blockedReason = canMove ? '' : actionProblem(hero, entry);
  const movementState = entry.movementUsed
    ? { label: 'Usado', icon: 'check_circle', className: 'text-text-muted border-outline/30 bg-surface-2' }
    : !canMove
      ? { label: 'Bloqueado', icon: 'lock', className: 'text-semantic-warning border-semantic-warning/30 bg-semantic-warning/5' }
      : remaining <= 0
        ? { label: 'Agotado', icon: 'do_not_disturb_on', className: 'text-text-muted border-outline/30 bg-surface-2' }
        : { label: 'Disponible', icon: 'radio_button_unchecked', className: 'text-semantic-hp border-semantic-hp/30 bg-semantic-hp/5' };

  return (
    <section aria-label="Recursos de tu turno" aria-live="polite" className={`rounded-lg border border-accent-gold/30 bg-surface-2/60 p-sm ${className}`}>
      <div className="mb-xs flex items-center justify-between gap-xs">
        <h3 className="text-label-sm font-semibold uppercase tracking-wide text-accent-gold">Recursos del turno</h3>
        <MechanicHelp ids={['turn-budget']} />
      </div>
      <div className="grid grid-cols-2 gap-xs lg:grid-cols-4">
        {resources.map(([field, label, icon]) => {
          const state = stateFor(hero, entry, entry[field], field === 'bonusActionUsed');
          return (
            <div key={field} className={`flex min-h-14 items-center gap-xs rounded border px-sm py-xs ${state.className}`}>
              <Icon name={icon} size={17} className="shrink-0" />
              <div className="min-w-0">
                <span className="block truncate text-label-sm font-semibold text-text-primary">{label}</span>
                <span className="block text-label-sm">{state.label}</span>
              </div>
            </div>
          );
        })}
        <div className={`flex min-h-14 items-center gap-xs rounded border px-sm py-xs ${movementState.className}`}>
          <Icon name="directions_run" size={18} className="shrink-0" />
          <div className="min-w-0">
            <span className="block text-label-sm font-semibold text-text-primary">Movimiento</span>
            <span className="block text-label-sm">{movementState.label} · <strong className="font-bold tabular-data">{remaining.toLocaleString('es-ES')} m restantes</strong></span>
            <span className="block text-label-sm text-text-secondary">{moved.toLocaleString('es-ES')} de {speed.toLocaleString('es-ES')} m usados</span>
          </div>
        </div>
      </div>
      {attacks > 0 && (entry.actionUsed || attacks > 1) && <p className="mt-xs text-label-sm text-accent-gold">
        {attacks === 1 ? 'Te queda 1 ataque.' : `Te quedan ${attacks} ataques.`}
      </p>}
      {blockedReason && <p role="status" className="mt-xs flex items-start gap-xs rounded border border-semantic-warning/30 bg-semantic-warning/5 p-xs text-label-sm text-semantic-warning">
        <Icon name="info" size={16} className="mt-0.5 shrink-0" />
        <span>No puedes actuar ahora: {blockedReason}</span>
      </p>}
      <p className="mt-xs text-label-sm text-text-secondary">La acción adicional requiere un rasgo o conjuro que la permita. La reacción necesita un desencadenante.</p>
    </section>
  );
}
