import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';

const PLAYER_STEPS = [
  {
    icon: 'groups',
    title: 'Entra a tu campaña',
    description: '¿Te pasaron un código? Toca el nombre de la campaña, elige «Unirse a una campaña» y pega el código. Para crear una ficha, toca «Crear personaje».',
    detail: 'Después, baja a «Personajes» y toca la tarjeta de tu héroe para abrir su ficha.',
    area: 'Arriba de la página · nombre de la campaña',
    action: 'Abrir selector de campaña',
    destination: 'campaign',
  },
  {
    icon: 'auto_stories',
    title: 'Consulta tu hoja',
    description: 'En tu ficha verás tus puntos de golpe, defensa (CA), atributos, equipo y capacidades. Cuéntale al director de juego qué quieres intentar.',
    detail: 'No necesitas memorizar las reglas: el director de juego te dirá qué hacer.',
    area: 'Más abajo · sección «Personajes»',
    action: 'Ir a mis personajes',
    destination: 'roster',
  },
  {
    icon: 'casino',
    title: 'Resuelve acciones con un d20',
    description: 'Cuando el director de juego te pida una prueba, tira el dado de 20 caras (d20) y suma el número que aparece en tu ficha.',
    detail: 'Si el total iguala o supera la dificultad, lo consigues. Ejemplo: 12 + 3 = 15; supera una dificultad de 13.',
    area: 'Más · Aprender a jugar',
    action: 'Practicar una tirada',
    destination: '/aprender',
  },
  {
    icon: 'swords',
    title: 'Juega por turnos',
    description: 'En combate, espera a que llegue tu turno. Para atacar, tira el d20 y suma tu bonificador de ataque. Si igualas la defensa (CA) del enemigo, haces daño.',
    detail: 'Abre «Mesa» para participar en el combate, responder a las tiradas y consultar las pistas del grupo.',
    area: 'Barra principal · Mesa',
    action: 'Abrir la mesa',
    destination: '/mesa',
  },
];

const DM_STEPS = [
  {
    icon: 'campaign',
    title: 'Prepara la campaña',
    description: 'Toca el nombre de la campaña y luego «Crear campaña». Escribe un nombre; después abre el mismo menú y toca «Compartir enlace».',
    detail: 'Envía ese código a tus jugadores. Ellos lo pegan al elegir «Unirse a una campaña».',
    area: 'Arriba de la página · nombre de la campaña',
    action: 'Abrir selector de campaña',
    destination: 'campaign',
  },
  {
    icon: 'auto_stories',
    title: 'Organiza la sesión',
    description: 'Elige «Campaña» en la barra del DM. Ahí encontrarás herramientas para preparar y dirigir la sesión.',
    detail: '«Mesa» abre el diario, las pistas y los recursos compartidos con el grupo.',
    area: 'Barra principal · Campaña',
    action: 'Abrir Campaña',
    destination: '/dm',
  },
  {
    icon: 'swords',
    title: 'Dirige el combate',
    description: 'Abre «Combate» en la barra del DM. Allí puedes ordenar los turnos y gestionar enemigos y encuentros.',
    detail: 'Abre «Pedir tirada al grupo» para solicitar una tirada. Los resultados del encuentro se guardan en «Mesa» → «Crónica».',
    area: 'Barra principal · Combate',
    action: 'Abrir Combate',
    destination: '/combate',
  },
  {
    icon: 'casino',
    title: 'Resuelve las tiradas',
    description: 'En una prueba, el jugador tira el d20 y suma su bonificador. Si llega a la dificultad que indiques, tiene éxito.',
    detail: 'Un ataque se compara con la defensa (CA) del enemigo. Si impacta, el jugador tira el daño.',
    area: 'Más · Aprender a jugar',
    action: 'Practicar una tirada',
    destination: '/aprender',
  },
];

export default function WelcomeTutorial({ open, onFinish, onPractice, onGoToArea, onRoleChange }) {
  const [role, setRole] = useState(null);
  const [step, setStep] = useState(0);
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const playerChoiceRef = useRef(null);
  const headingRef = useRef(null);
  const previousFocusRef = useRef(null);
  const steps = role === 'dm' ? DM_STEPS : PLAYER_STEPS;
  const current = role ? steps[step] : null;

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
  }, [open, role]);

  if (!open) return null;

  const finish = () => {
    setStep(0);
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
    setRole(nextRole);
    onRoleChange?.(nextRole);
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-canvas/85 p-md backdrop-blur-md sm:p-lg">
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-tutorial-title"
        aria-describedby={role ? 'welcome-tutorial-description' : 'welcome-tutorial-choice-description'}
        onKeyDown={handleKeyDown}
        className="max-h-[calc(100dvh-2rem)] w-full max-w-[32rem] overflow-y-auto rounded-xl border border-accent-gold/40 bg-surface-1 p-md shadow-2xl sm:p-lg"
      >
        <div className="flex items-start justify-between gap-md">
          <div className="min-w-0">
            <p className="text-label-lg font-semibold uppercase tracking-wide text-accent-gold">
              {role
                ? `Guía ${role === 'dm' ? 'para quien dirige' : 'para jugador'} · Paso ${step + 1} de ${steps.length}`
                : 'Guía rápida · Elige un recorrido'}
            </p>
            <h2
              ref={headingRef}
              id="welcome-tutorial-title"
              tabIndex="-1"
              className="mt-xs font-display text-title-lg text-text-primary focus:outline-none"
            >
              {role ? current.title : '¿Cómo quieres participar?'}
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

        {role && (
          <div className="mt-md flex gap-xs" aria-hidden="true">
            {steps.map((item, index) => (
              <span
                key={item.title}
                className={`h-1.5 flex-1 rounded-full ${index <= step ? 'bg-accent-gold' : 'bg-surface-2'}`}
              />
            ))}
          </div>
        )}

        {role ? (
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
              <div className="mt-md rounded-lg border border-accent-gold/30 bg-accent-gold/5 p-sm">
                <p className="text-label-lg font-semibold uppercase tracking-wide text-accent-gold">
                  Dónde tocar
                </p>
                <p className="mt-xs text-body-sm text-text-primary">{current.area}</p>
                <button
                  type="button"
                  onClick={() => onGoToArea(current.destination)}
                  className="mt-xs inline-flex min-h-11 w-full items-center justify-between gap-sm rounded bg-surface-2 px-sm text-left text-body-sm font-semibold text-text-primary hover:border hover:border-accent-gold/50"
                >
                  <span className="inline-flex min-w-0 items-center gap-xs">
                    <Icon name="touch_app" size={18} className="shrink-0 text-accent-gold" />
                    <span className="truncate">Toca aquí: {current.action}</span>
                  </span>
                  <Icon name="arrow_forward" size={18} className="shrink-0 text-accent-gold" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-lg">
            <p id="welcome-tutorial-choice-description" className="text-body-sm leading-relaxed text-text-secondary">
              Elige el recorrido que te interesa; te mostraremos las herramientas y reglas básicas para ese papel.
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
                  <span className="block text-body-sm font-semibold text-text-primary">Vivir la aventura</span>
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
                  <span className="block text-body-sm font-semibold text-text-primary">Dirigir la partida</span>
                  <span className="mt-xs block text-label-lg leading-relaxed text-text-secondary">
                    Crea la campaña, invita al grupo y controla los combates.
                  </span>
                </span>
              </button>
            </div>
          </div>
        )}

        <div className="mt-lg flex flex-col-reverse gap-xs sm:flex-row sm:items-center sm:justify-between">
          {role ? (
            <div className="flex flex-wrap gap-xs">
              <button
                type="button"
                onClick={() => {
                  setStep(0);
                  setRole(null);
                }}
                className="min-h-11 rounded px-md text-body-sm font-semibold text-text-secondary hover:text-text-primary"
              >
                Cambiar rol
              </button>
              {step > 0 && (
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
          {role && (step < steps.length - 1 ? (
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
          ))}
        </div>
      </section>
    </div>
  );
}
