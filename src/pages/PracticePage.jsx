import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useReturn } from '../utils/navigation';
import BeginnerModeToggle from '../components/BeginnerModeToggle';
import Icon from '../components/Icon';
import { useGame } from '../context/GameContext';
import { MINI_TUTORIALS } from '../data/miniTutorials';
import { damagePool } from '../utils/character';

const STEPS = [
  {
    title: 'Una prueba: ¿lo consigues?',
    description: 'Cuando intentas algo incierto, el DM puede pedirte una prueba. Suma el dado de 20 caras y tu bonificador.',
    action: 'Tirar prueba',
  },
  {
    title: 'Un ataque: ¿impacta?',
    description: 'Suma tu bonificador de ataque al d20. Si igualas o superas la CA del objetivo, impactas; un 1 natural falla y un 20 natural impacta.',
    action: 'Tirar ataque',
  },
  {
    title: 'Daño: ¿cuánto quita?',
    description: 'El daño se tira después de impactar. Los dados del daño se suman al modificador indicado por tu arma o conjuro.',
    action: 'Tirar daño de práctica',
  },
];

export default function PracticePage() {
  const navigate = useNavigate();
  const goBack = useReturn();
  const { requestDiceRoll } = useGame();
  const [step, setStep] = useState(0);
  const [result, setResult] = useState(null);
  const [completed, setCompleted] = useState([]);
  const [critical, setCritical] = useState(false);
  const current = STEPS[step];

  const rollCurrentStep = async () => {
    const damage = step > 0 ? damagePool('1d8+2', step === 2 && critical) : null;
    const roll = await requestDiceRoll({
      title: current.action,
      attack: step === 1,
      damage,
      dice: step === 2 ? damage.dice : [20],
    });
    if (!roll) return;
    const [natural] = roll.rolls;
    if (step === 2) {
      const total = roll.rolls.reduce((sum, face) => sum + face, 2);
      setResult({ label: 'Daño de práctica', detail: `${damage.notation} · ${roll.rolls.join(' + ')} + 2`, total });
    } else {
      if (step === 1) setCritical(natural === 20);
      const bonus = step === 0 ? 3 : 4;
      const dc = step === 0 ? 12 : 13;
      const total = natural + bonus;
      const success = step === 0
        ? total >= dc
        : natural === 20 || (natural !== 1 && total >= dc);
      setResult({
        label: step === 0 ? 'Prueba de habilidad' : 'Ataque de práctica',
        detail: `d20 (${natural}) + ${bonus} = ${total} · ${step === 0 ? 'CD' : 'CA'} ${dc}`,
        total,
        success,
        natural,
      });
    }
    setCompleted((previous) => previous.includes(step) ? previous : [...previous, step]);
  };

  const changeStep = (nextStep) => {
    setStep(nextStep);
    setResult(null);
  };

  return (
    <div className="min-h-screen bg-canvas text-text-primary">
      <header className="sticky top-0 z-30 border-b border-outline/40 bg-canvas/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-sm px-md py-sm">
          <button
            type="button"
            onClick={goBack}
            className="inline-flex min-h-11 items-center gap-xs text-label-sm text-text-secondary hover:text-accent-gold"
          >
            <Icon name="arrow_back" size={18} />
            Volver
          </button>
          <BeginnerModeToggle />
        </div>
      </header>

      <main className="mx-auto flex max-w-3xl flex-col gap-md px-md py-lg pb-12">
        <section className="rounded-xl border border-accent-gold/35 bg-surface-1 p-md sm:p-lg">
          <span className="text-label-sm font-semibold uppercase tracking-wider text-accent-gold">
            Práctica sin riesgo
          </span>
          <h1 className="fantasy-title mt-xs text-title-lg text-text-primary sm:text-headline-lg">Aprende jugando</h1>
          <button type="button" onClick={() => navigate('/?guia=1')} className="inline-flex min-h-11 items-center gap-xs text-label-lg text-accent-gold">
            <Icon name="school" size={18} /> Cómo empezar
          </button>
          <p className="mt-xs text-body-sm leading-relaxed text-text-secondary">
            Prueba las tiradas básicas. Nada de lo que hagas aquí cambia personajes, recursos ni la campaña.
          </p>
          <div
            className="mt-md flex items-center gap-xs"
            role="progressbar"
            aria-label="Progreso de práctica"
            aria-valuemin={1}
            aria-valuemax={STEPS.length + 1}
            aria-valuenow={step + 1}
            aria-valuetext={`Paso ${step + 1} de ${STEPS.length + 1}${step < STEPS.length ? `: ${STEPS[step].title}` : ': resumen'}`}
          >
            {[0, 1, 2, 3].map((item) => (
              <span
                key={item}
                className={`h-1.5 flex-1 rounded-full ${item <= step ? 'bg-accent-gold' : 'bg-surface-2'}`}
              />
            ))}
          </div>
          <div className="mt-xs flex items-center justify-between gap-sm">
            <p className="text-label-sm text-text-muted">
              {step < STEPS.length ? STEPS[step].title : 'Resumen'}
            </p>
            <p className="shrink-0 text-label-sm font-semibold tabular-data text-accent-gold">
              {step + 1} / {STEPS.length + 1}
            </p>
          </div>
        </section>

        {step < STEPS.length ? (
          <section className="rounded-xl border border-outline/35 bg-surface-1 p-md sm:p-lg">
            <h2 className="epic-heading text-title-md font-semibold text-accent-gold">{current.title}</h2>
            <p className="mt-xs text-body-sm leading-relaxed text-text-secondary">{current.description}</p>
            {step === 0 && (
              <div className="mt-sm rounded bg-surface-2 p-sm text-label-sm text-text-secondary">
                Ejemplo: trepar un muro puede ser Atletismo. El DM decide la dificultad y tú sumas el bonificador que aparece en tu hoja.
              </div>
            )}
            {step === 1 && (
              <div className="mt-sm rounded bg-surface-2 p-sm text-label-sm text-text-secondary">
                Un ataque no usa una CD: se compara con la Clase de Armadura (CA) del enemigo.
              </div>
            )}
            {step === 2 && (
              <div className="mt-sm rounded bg-surface-2 p-sm text-label-sm text-text-secondary">
                {critical ? '¡Crítico! Tira dos d8 y suma el modificador una sola vez.' :
                  'Este dado es solo un ejemplo. En una partida real, sigue la fórmula del arma o conjuro de tu personaje.'}
              </div>
            )}

            {result && (
              <div className={`mt-md rounded-lg border p-md ${result.success === false ? 'border-semantic-warning/40 bg-semantic-warning/10' : 'border-semantic-hp/40 bg-semantic-hp/10'}`} role="status" aria-live="polite">
                <p className="text-label-sm text-text-secondary">{result.label}</p>
                <p className="mt-xs text-title-md font-bold text-text-primary">{result.detail}</p>
                {typeof result.success === 'boolean' && (
                  <p className="mt-xs text-body-sm font-semibold text-text-primary">
                    {result.success ? '¡Éxito!' : 'No se alcanzó el objetivo; también es parte del juego.'}
                  </p>
                )}
                {step === 2 && <p className="mt-xs text-label-sm text-text-secondary">En la partida, tira daño solo si el ataque impactó.</p>}
              </div>
            )}

            <div className="mt-md flex flex-col gap-xs sm:flex-row">
              <button
                type="button"
                onClick={rollCurrentStep}
                className="min-h-12 flex-1 rounded bg-accent-gold px-md py-sm font-semibold text-on-accent-gold"
              >
                <Icon name="casino" size={17} className="mr-xs inline" />
                {current.action}
              </button>
              <button
                type="button"
                disabled={!completed.includes(step)}
                onClick={() => changeStep(step + 1)}
                className="min-h-12 rounded border border-outline/40 bg-surface-2 px-md py-sm font-semibold text-text-primary disabled:opacity-40"
              >
                Siguiente
                <Icon name="arrow_forward" size={17} className="ml-xs inline" />
              </button>
            </div>
          </section>
        ) : (
          <section className="rounded-xl border border-semantic-hp/40 bg-surface-1 p-md sm:p-lg">
            <Icon name="check_circle" size={28} className="text-semantic-hp" />
            <h2 className="epic-heading mt-sm text-title-md font-semibold text-text-primary">Ya conoces lo esencial</h2>
            <p className="mt-xs text-body-sm leading-relaxed text-text-secondary">
              Di qué quieres intentar; el DM te orientará sobre la tirada. No hace falta memorizar todas las reglas para empezar.
            </p>
            <div className="mt-md flex flex-col gap-xs sm:flex-row">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="min-h-12 rounded bg-accent-gold px-md py-sm font-semibold text-on-accent-gold"
              >
                Volver a mi grupo
              </button>
              <button
                type="button"
                onClick={() => changeStep(0)}
                className="min-h-12 rounded border border-outline/40 bg-surface-2 px-md py-sm font-semibold text-text-primary"
              >
                Practicar otra vez
              </button>
            </div>
          </section>
        )}

        <section
          aria-labelledby="mini-tutorials-title"
          className="rounded-xl border border-outline/35 bg-surface-1 p-md sm:p-lg"
        >
          <h2 id="mini-tutorials-title" className="epic-heading text-title-md text-accent-gold">
            Minitutoriales
          </h2>
          <p className="mt-sm text-body-sm leading-relaxed text-text-secondary">
            Reglas cortas, resumidas de los manuales. Toca una para abrirla.
          </p>
          <div className="mt-md flex flex-col gap-sm">
            {MINI_TUTORIALS.map((tutorial) => (
              <details
                key={tutorial.id}
                className="group overflow-hidden rounded-lg border border-outline/30 bg-surface-2 transition-colors open:border-accent-gold/40"
              >
                <summary className="flex min-h-12 cursor-pointer list-none items-center gap-sm px-md py-sm transition-colors hover:bg-surface-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent-gold">
                  <span className="flex min-w-0 flex-1 items-start gap-sm">
                    <Icon
                      name={tutorial.icon}
                      size={20}
                      className="mt-0.5 shrink-0 text-accent-gold"
                    />
                    <span className="min-w-0">
                      <span className="block text-body-sm font-semibold leading-snug text-text-primary">
                        {tutorial.title}
                      </span>
                      <span className="mt-0.5 block text-label-sm font-normal leading-snug text-text-secondary">
                        {tutorial.summary}
                      </span>
                    </span>
                  </span>
                  <Icon
                    name="expand_more"
                    size={20}
                    className="shrink-0 text-text-muted transition-transform group-open:rotate-180"
                  />
                </summary>
                <div className="border-t border-outline/20 px-md py-sm">
                  <ol className="flex list-decimal flex-col gap-xs pl-md text-body-sm leading-relaxed text-text-primary marker:font-semibold marker:text-accent-gold">
                    {tutorial.steps.map((step) => (
                      <li key={step} className="pl-xs">
                        {step}
                      </li>
                    ))}
                  </ol>
                  <p className="mt-sm border-t border-outline/20 pt-xs text-label-sm font-normal text-text-muted">
                    {tutorial.source}
                  </p>
                </div>
              </details>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
