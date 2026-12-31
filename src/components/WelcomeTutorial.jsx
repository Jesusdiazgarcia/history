import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { DM_OVERVIEW_STEPS, DM_STEPS, PLAYER_OVERVIEW_STEPS, PLAYER_STEPS } from './tutorialGuides';

function TutorialFlow({ steps }) {
  const description = steps.map(({ label }) => label).join(' → ');
  return (
    <div className="mt-md rounded-lg border border-outline/30 bg-canvas/50 p-sm">
      <p className="text-label-sm font-semibold uppercase tracking-wide text-accent-gold">Sigue este recorrido</p>
      <div role="img" aria-label={`Ruta visual: ${description}`} className="mt-xs flex items-center justify-between gap-xxs">
        {steps.map((item, index) => (
          <span key={item.label} className="contents">
            <span aria-hidden="true" className="flex min-w-0 flex-1 flex-col items-center gap-1 rounded-md border border-accent-gold/25 bg-surface-2 px-1 py-xs text-center">
              <Icon name={item.icon} size={18} className="shrink-0 text-accent-gold" />
              <span className="max-w-full break-words text-label-sm font-semibold leading-tight text-text-primary">{item.label}</span>
            </span>
            {index < steps.length - 1 && <Icon aria-hidden="true" name="arrow_forward" size={15} className="shrink-0 text-text-muted" />}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function WelcomeTutorial({ open, onFinish, onPractice, onGoToArea, onRoleChange }) {
  const [role, setRole] = useState(null);
  const [level, setLevel] = useState(null);
  const [step, setStep] = useState(0);
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const playerChoiceRef = useRef(null);
  const headingRef = useRef(null);
  const previousFocusRef = useRef(null);
  const steps = !role ? [] : level === 1
    ? (role === 'dm' ? DM_OVERVIEW_STEPS : PLAYER_OVERVIEW_STEPS)
    : (role === 'dm' ? DM_STEPS : PLAYER_STEPS);
  const current = role && level ? steps[step] : null;

  useEffect(() => {
    if (!open) return;
    const activeElement = document.activeElement;
    if (!dialogRef.current?.contains(activeElement)) {
      previousFocusRef.current = activeElement instanceof HTMLElement && activeElement !== document.body
        ? activeElement
        : null;
    }
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (role) headingRef.current?.focus();
    else playerChoiceRef.current?.focus();
  }, [open, role, level]);

  if (!open) return null;

  const finish = () => {
    setStep(0);
    setLevel(null);
    setRole(null);
    onFinish();
    window.requestAnimationFrame(() => {
      const previousFocus = previousFocusRef.current;
      const focusTarget = previousFocus?.isConnected && previousFocus.getClientRects().length > 0
        ? previousFocus
        : document.getElementById('dashboard-title');
      focusTarget?.focus();
    });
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

  const chooseRole = (nextRole) => {
    setStep(0);
    setLevel(null);
    setRole(nextRole);
    onRoleChange?.(nextRole);
  };

  const chooseLevel = (nextLevel) => {
    setStep(0);
    setLevel(nextLevel);
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-canvas/85 p-md backdrop-blur-md sm:p-lg">
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-tutorial-title"
        aria-describedby={!role ? 'welcome-tutorial-choice-description' : !level ? 'welcome-tutorial-level-description' : 'welcome-tutorial-description'}
        onKeyDown={handleKeyDown}
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-[44rem] flex-col overflow-hidden rounded-xl border border-accent-gold/40 bg-surface-1 p-md shadow-2xl sm:p-lg"
      >
        <div className="flex items-start justify-between gap-md">
          <div className="min-w-0">
            <p className="text-label-lg font-semibold uppercase tracking-wide text-accent-gold">
              {current
                ? `Nivel ${level} · ${role === 'dm' ? 'Guía para el DM' : 'Guía para jugador'} · Paso ${step + 1} de ${steps.length}`
                : role
                  ? `Tutorial en dos niveles · ${role === 'dm' ? 'DM' : 'Jugador'}`
                  : 'Tutorial en dos niveles · Elige un perfil'}
            </p>
            <h2
              ref={headingRef}
              id="welcome-tutorial-title"
              tabIndex="-1"
              className="mt-xs font-display text-title-lg text-text-primary focus:outline-none"
            >
              {current ? current.title : role ? 'Elige el nivel de detalle' : '¿Qué recorrido quieres aprender?'}
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={finish}
            aria-label="Cerrar tutorial"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-outline/40 bg-surface-2 text-text-secondary hover:text-text-primary"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        {current && (
          <div className="mt-md flex gap-xs" aria-hidden="true">
            {steps.map((item, index) => (
              <span
                key={item.title}
                className={`h-1.5 flex-1 rounded-full ${index <= step ? 'bg-accent-gold' : 'bg-surface-2'}`}
              />
            ))}
          </div>
        )}

        {current ? (
          <div
            aria-live="polite"
            aria-atomic="true"
            className="mt-lg flex min-h-0 flex-1 items-start gap-sm overflow-y-auto overscroll-contain rounded-lg border border-outline/30 bg-surface-2 p-md"
          >
            <Icon name={current.icon} size={22} className="mt-0.5 shrink-0 text-accent-gold" />
            <div className="min-w-0 flex-1">
              <p className="text-label-sm font-semibold uppercase tracking-wide text-accent-gold">Qué vas a hacer ahora</p>
              <p id="welcome-tutorial-description" className="text-body-sm leading-relaxed text-text-primary">
                {current.description}
              </p>
              <TutorialFlow steps={current.visual} />
              <div className="mt-md rounded-lg border border-accent-gold/30 bg-accent-gold/5 p-sm">
                <p className="text-label-lg font-semibold uppercase tracking-wide text-accent-gold">Dónde tocar</p>
                <p className="mt-xs text-body-sm text-text-primary">{current.area}</p>
                <p className="mt-xs text-label-sm text-text-secondary">Al abrirla, terminará el tutorial y podrás probarlo en la pantalla.</p>
                <button
                  type="button"
                  onClick={() => onGoToArea(current.destination)}
                  className="mt-xs inline-flex min-h-11 w-full items-center justify-between gap-sm rounded bg-surface-2 px-sm py-xs text-left text-body-sm font-semibold text-text-primary hover:border hover:border-accent-gold/50"
                >
                  <span className="inline-flex min-w-0 items-center gap-xs">
                    <Icon name="touch_app" size={18} className="shrink-0 text-accent-gold" />
                    <span className="break-words">Abrir: {current.action}</span>
                  </span>
                  <Icon name="arrow_forward" size={18} className="shrink-0 text-accent-gold" />
                </button>
              </div>
              <p className="mt-sm text-body-sm leading-relaxed text-text-secondary">{current.detail}</p>
              <div className="mt-md grid gap-xs sm:grid-cols-2">
                <div className="rounded-lg border border-semantic-hp/25 bg-semantic-hp/5 p-sm">
                  <p className="text-label-sm font-semibold uppercase tracking-wide text-semantic-hp">Comprueba esto</p>
                  <p className="mt-xs text-body-sm leading-relaxed text-text-primary">{current.result}</p>
                </div>
                <div className="rounded-lg border border-accent-gold/25 bg-accent-gold/5 p-sm">
                  <p className="text-label-sm font-semibold uppercase tracking-wide text-accent-gold">Consejo del tutorial</p>
                  <p className="mt-xs text-body-sm leading-relaxed text-text-secondary">{current.tip}</p>
                </div>
              </div>
            </div>
          </div>
        ) : role ? (
          <div className="mt-lg min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <p id="welcome-tutorial-level-description" className="text-body-sm leading-relaxed text-text-secondary">
              Elige cuánto acompañamiento quieres. Ambos niveles son modales; el segundo explica cada acción y cómo comprobarla.
            </p>
            <div className="mt-md grid gap-sm sm:grid-cols-2">
              <button
                type="button"
                onClick={() => chooseLevel(1)}
                className="group flex min-h-40 flex-col items-start rounded-lg border border-outline/40 bg-surface-2 p-md text-left hover:border-accent-gold/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-gold"
              >
                <span className="rounded-full border border-accent-gold/35 bg-accent-gold/10 px-sm py-0.5 text-label-sm font-semibold text-accent-gold">Nivel 1 · 4 paradas</span>
                <span className="mt-sm block text-body-sm font-semibold text-text-primary">Mapa visual</span>
                <span className="mt-xs block text-label-lg leading-relaxed text-text-secondary">Ubica el recorrido completo y las pantallas clave en pocos minutos.</span>
                <span aria-hidden="true" className="mt-md flex w-full items-center justify-between rounded bg-canvas/60 px-sm py-xs text-label-sm font-semibold text-accent-gold">
                  <span>Empezar · explorar · jugar</span><Icon name="arrow_forward" size={16} />
                </span>
              </button>
              <button
                type="button"
                onClick={() => chooseLevel(2)}
                className="group flex min-h-40 flex-col items-start rounded-lg border border-accent-gold/45 bg-accent-gold/5 p-md text-left hover:border-accent-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-gold"
              >
                <span className="rounded-full border border-accent-gold/35 bg-accent-gold/10 px-sm py-0.5 text-label-sm font-semibold text-accent-gold">Nivel 2 · 8 pasos</span>
                <span className="mt-sm block text-body-sm font-semibold text-text-primary">Acompañamiento completo</span>
                <span className="mt-xs block text-label-lg leading-relaxed text-text-secondary">Ve dónde tocar, qué hacer, qué revisar y cómo continuar.</span>
                <span aria-hidden="true" className="mt-md flex w-full items-center justify-between rounded bg-canvas/60 px-sm py-xs text-label-sm font-semibold text-accent-gold">
                  <span>Dónde · acción · comprobación</span><Icon name="arrow_forward" size={16} />
                </span>
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-lg min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <p id="welcome-tutorial-choice-description" className="text-body-sm leading-relaxed text-text-secondary">
              Primero elige si vas a aprender el recorrido de jugador o de DM. Después podrás escoger entre una vista rápida y una guía paso a paso. Esto no cambia permisos ni rol de campaña.
            </p>
            <div className="mt-md grid gap-sm sm:grid-cols-2">
              <button
                ref={playerChoiceRef}
                type="button"
                onClick={() => chooseRole('player')}
                className="group flex min-h-24 items-start gap-sm rounded-lg border border-outline/40 bg-surface-2 p-md text-left hover:border-accent-gold/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-gold"
              >
                <Icon name="person" size={22} className="mt-0.5 shrink-0 text-accent-gold" />
                <span className="min-w-0">
                  <span className="block text-body-sm font-semibold text-text-primary">Aprender como jugador</span>
                  <span className="mt-xs block text-label-lg leading-relaxed text-text-secondary">
                    Usa un héroe, abre su ficha y juega sus turnos.
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => chooseRole('dm')}
                className="group flex min-h-24 items-start gap-sm rounded-lg border border-outline/40 bg-surface-2 p-md text-left hover:border-accent-gold/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-gold"
              >
                <Icon name="shield_person" size={22} className="mt-0.5 shrink-0 text-accent-gold" />
                <span className="min-w-0">
                  <span className="block text-body-sm font-semibold text-text-primary">Aprender como DM</span>
                  <span className="mt-xs block text-label-lg leading-relaxed text-text-secondary">
                    Crea la campaña, invita al grupo y controla los combates.
                  </span>
                </span>
              </button>
            </div>
          </div>
        )}

        <div className="mt-lg flex shrink-0 flex-col-reverse gap-xs sm:flex-row sm:items-center sm:justify-between">
          {role ? (
            <div className="flex flex-wrap gap-xs">
              <button
                type="button"
                onClick={() => {
                  setStep(0);
                  if (level) setLevel(null);
                  else setRole(null);
                }}
                className="min-h-11 rounded px-md text-body-sm font-semibold text-text-secondary hover:text-text-primary"
              >
                {level ? 'Cambiar nivel' : 'Cambiar perfil'}
              </button>
              {level && step > 0 && (
                <button
                  type="button"
                  onClick={() => setStep((previous) => previous - 1)}
                  className="min-h-11 rounded px-md text-body-sm font-semibold text-text-secondary hover:text-text-primary"
                >
                  Anterior
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={finish}
              className="min-h-11 rounded px-md text-body-sm font-semibold text-text-secondary hover:text-text-primary"
            >
              Ahora no
            </button>
          )}
          {current && (step < steps.length - 1 ? (
            <button
              type="button"
              onClick={() => setStep((previous) => previous + 1)}
              className="inline-flex min-h-11 items-center justify-center gap-xs rounded bg-accent-gold px-md text-body-sm font-semibold text-on-accent-gold hover:brightness-110"
            >
              Siguiente
              <Icon name="arrow_forward" size={18} />
            </button>
          ) : level === 1 ? (
            <div className="flex flex-col gap-xs sm:flex-row">
              <button
                type="button"
                onClick={() => chooseLevel(2)}
                className="min-h-11 rounded bg-accent-gold px-md text-body-sm font-semibold text-on-accent-gold hover:brightness-110"
              >
                Continuar con nivel 2
              </button>
              <button
                type="button"
                onClick={finish}
                className="min-h-11 rounded border border-outline/40 bg-surface-2 px-md text-body-sm font-semibold text-text-primary hover:border-accent-gold/50"
              >
                Empezar a jugar
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-xs sm:flex-row">
              <button
                type="button"
                onClick={finish}
                className="min-h-11 rounded bg-accent-gold px-md text-body-sm font-semibold text-on-accent-gold hover:brightness-110"
              >
                Empezar a jugar
              </button>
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
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
