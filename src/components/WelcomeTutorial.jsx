import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';

const STEPS = [
  {
    icon: 'groups',
    title: 'Prepara tu grupo',
    description: 'Crea un personaje, importa una ficha o abre una existente. En cada ficha puedes consultar atributos, equipo y capacidades.',
    detail: 'Toca «Crear personaje» para añadir uno, importa fichas desde Menú o abre una tarjeta para consultar su hoja.',
  },
  {
    icon: 'auto_stories',
    title: 'Describe lo que intentas',
    description: 'Cada jugador interpreta a un héroe. Cuenta qué quieres hacer; quien dirige la partida describe el mundo y decide si hace falta una tirada.',
    detail: 'No necesitas conocer todas las reglas para empezar.',
  },
  {
    icon: 'casino',
    title: 'Resuelve acciones con un d20',
    description: 'Cuando te pidan una prueba, tira un d20 y suma el bonificador indicado. Si el total iguala o supera la dificultad (CD), tienes éxito.',
    detail: 'Ejemplo: 12 + 3 = 15; supera una CD 13.',
  },
  {
    icon: 'swords',
    title: 'Juega los turnos y usa tus herramientas',
    description: 'En combate, tira iniciativa y actúa por turnos. Para atacar, compara d20 + bonificador de ataque con la CA; si impactas, tira daño.',
    detail: 'Mesa reúne notas y recursos de campaña; Menú abre combate, la guía y las herramientas del DM.',
  },
];

export default function WelcomeTutorial({ open, onFinish, onPractice }) {
  const [step, setStep] = useState(0);
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const current = STEPS[step];

  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  if (!open) return null;

  const finish = () => {
    setStep(0);
    onFinish();
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      finish();
      return;
    }

    if (event.key !== 'Tab') return;
    const focusable = dialogRef.current?.querySelectorAll('button:not(:disabled)');
    if (!focusable?.length) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-canvas/85 p-md backdrop-blur-md sm:p-lg">
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-tutorial-title"
        aria-describedby="welcome-tutorial-description"
        onKeyDown={handleKeyDown}
        className="max-h-[calc(100dvh-2rem)] w-full max-w-[32rem] overflow-y-auto rounded-xl border border-accent-gold/40 bg-surface-1 p-md shadow-2xl sm:p-lg"
      >
        <div className="flex items-start justify-between gap-md">
          <div className="min-w-0">
            <p className="text-label-lg font-semibold uppercase tracking-wide text-accent-gold">
              Guía rápida · Paso {step + 1} de {STEPS.length}
            </p>
            <h2 id="welcome-tutorial-title" className="mt-xs font-display text-title-lg text-text-primary">
              {current.title}
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={finish}
            aria-label="Cerrar guía rápida"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-outline/40 bg-surface-2 text-text-secondary hover:text-text-primary"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        <div className="mt-md flex gap-xs" aria-hidden="true">
          {STEPS.map((item, index) => (
            <span
              key={item.title}
              className={`h-1.5 flex-1 rounded-full ${index <= step ? 'bg-accent-gold' : 'bg-surface-2'}`}
            />
          ))}
        </div>

        <div
          aria-live="polite"
          aria-atomic="true"
          className="mt-lg flex items-start gap-sm rounded-lg border border-outline/30 bg-surface-2 p-md"
        >
          <Icon name={current.icon} size={22} className="mt-0.5 shrink-0 text-accent-gold" />
          <div>
            <p id="welcome-tutorial-description" className="text-body-sm leading-relaxed text-text-primary">
              {current.description}
            </p>
            <p className="mt-sm text-body-sm leading-relaxed text-text-secondary">{current.detail}</p>
          </div>
        </div>

        <div className="mt-lg flex flex-col-reverse gap-xs sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={finish}
            className="min-h-11 rounded px-md text-body-sm font-semibold text-text-secondary hover:text-text-primary"
          >
            Ahora no
          </button>
          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStep((previous) => previous + 1)}
              className="inline-flex min-h-11 items-center justify-center gap-xs rounded bg-accent-gold px-md text-body-sm font-semibold text-on-accent-gold hover:brightness-110"
            >
              Siguiente
              <Icon name="arrow_forward" size={18} />
            </button>
          ) : (
            <div className="flex flex-col gap-xs sm:flex-row">
              <button
                type="button"
                onClick={() => {
                  finish();
                  onPractice();
                }}
                className="min-h-11 rounded border border-outline/40 bg-surface-2 px-md text-body-sm font-semibold text-text-primary hover:border-accent-gold/50"
              >
                Practicar tiradas
              </button>
              <button
                type="button"
                onClick={finish}
                className="min-h-11 rounded bg-accent-gold px-md text-body-sm font-semibold text-on-accent-gold hover:brightness-110"
              >
                Empezar a jugar
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
