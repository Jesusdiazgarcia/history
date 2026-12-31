import { useId } from 'react';
import Icon from './Icon';

export default function CharacterBackstory({ value, onChange, creating = false, reading = false }) {
  const hintId = useId();
  const story = typeof value === 'string' ? value : '';
  return (
    <details className="character-backstory sheet-print-hide group min-w-0 rounded-lg border-subtle bg-surface-1">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-sm rounded-lg px-sm py-sm text-accent-gold">
        <Icon name="auto_stories" size={19} className="shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block text-body-sm font-semibold">Historia del personaje</span>
          <span className="block text-label-sm text-text-secondary">
            {creating ? 'Opcional · Puedes completarla más tarde' : reading ? 'Leer historia' :
              story.trim() ? 'Leer o editar' : 'Escribir historia'}
          </span>
        </span>
        <Icon name="expand_more" size={18} className="shrink-0 group-open:rotate-180" />
      </summary>
      <div className="flex min-w-0 flex-col gap-sm px-sm pb-sm">
        {reading ? (
          <p className="whitespace-pre-wrap text-base leading-relaxed text-text-primary [overflow-wrap:anywhere]">
            {story.trim() ? story : 'Aún no hay historia escrita.'}
          </p>
        ) : (
          <>
            <p id={hintId} className="text-label-sm text-text-secondary">
              {creating ? 'Puedes editarla después en Ficha → Atributos.' : 'Los cambios se guardan automáticamente.'}
              {' '}Se incluye al compartir la ficha.
            </p>
            <textarea
              aria-label="Historia del personaje"
              aria-describedby={hintId}
              rows={creating ? 5 : 8}
              value={story}
              onChange={event => onChange(event.target.value)}
              placeholder="¿De dónde vienes? ¿Qué te hizo dejar tu hogar? ¿A quién buscas?"
              className="w-full min-w-0 resize-y rounded-md border-subtle bg-surface-2 p-sm text-base leading-relaxed text-text-primary focus-visible:outline-accent-gold"
            />
          </>
        )}
      </div>
    </details>
  );
}
