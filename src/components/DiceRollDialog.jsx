import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { parsePhysicalDiceResults } from '../utils/diceRoll';

const delay = (duration) => new Promise((resolve) => setTimeout(resolve, duration));

const DIE_SHAPES = {
  4: {
    className: 'dice-d4',
    outline: 'M50 5 95 91 5 91Z',
    faces: [
      'M50 5 50 91 5 91Z',
      'M50 5 95 91 50 91Z',
      'M5 91 50 91 95 91Z',
    ],
    seams: 'M50 5 50 91M5 91H95',
    value: [50, 66],
  },
  6: {
    className: 'dice-d6',
    outline: 'M50 4 91 27 91 76 50 100 9 76 9 27Z',
    faces: [
      'M50 4 91 27 50 51 9 27Z',
      'M9 27 50 51 50 100 9 76Z',
      'M91 27 91 76 50 100 50 51Z',
    ],
    seams: 'M50 4V51M9 27 50 51 91 27M50 51V100',
    value: [67, 74],
  },
  8: {
    className: 'dice-d8',
    outline: 'M50 4 94 52 50 100 6 52Z',
    faces: [
      'M50 4 50 52 6 52Z',
      'M50 4 94 52 50 52Z',
      'M6 52 50 52 50 100Z',
      'M50 52 94 52 50 100Z',
    ],
    seams: 'M50 4V100M6 52H94M6 52 50 52 94 52',
    value: [50, 61],
  },
  10: {
    className: 'dice-d10',
    outline: 'M50 4 82 20 62 43 94 61 50 100 6 61 38 43 18 20Z',
    faces: [
      'M50 4 82 20 62 43 50 52Z',
      'M50 4 50 52 38 43 18 20Z',
      'M82 20 94 61 62 43Z',
      'M18 20 38 43 6 61Z',
      'M62 43 94 61 50 100 50 52Z',
      'M38 43 50 52 50 100 6 61Z',
    ],
    seams: 'M50 4 50 52 50 100M18 20 62 43 94 61M82 20 38 43 6 61M38 43H62',
    value: [50, 63],
  },
  12: {
    className: 'dice-d12',
    outline: 'M50 4 89 31 74 82 26 82 11 31Z',
    faces: [
      'M50 4 69 31 50 49 31 31Z',
      'M50 4 89 31 69 31Z',
      'M89 31 74 82 62 59 69 31Z',
      'M74 82 26 82 38 59 62 59Z',
      'M26 82 11 31 31 31 38 59Z',
      'M11 31 50 4 31 31Z',
      'M31 31 50 49 38 59Z',
      'M69 31 62 59 50 49Z',
    ],
    seams: 'M50 4 50 49 50 82M11 31 31 31 50 49 69 31 89 31M26 82 38 59 50 49 62 59 74 82M31 31 38 59M69 31 62 59',
    value: [50, 61],
  },
  20: {
    className: 'dice-d20',
    outline: 'M50 4 81 15 96 41 86 73 63 96 37 96 14 73 4 41 19 15Z',
    faces: [
      'M50 4 35 39 19 15Z',
      'M50 4 65 39 35 39Z',
      'M50 4 81 15 65 39Z',
      'M19 15 35 39 4 41Z',
      'M81 15 96 41 65 39Z',
      'M4 41 35 39 50 66 14 73Z',
      'M35 39 65 39 50 66Z',
      'M65 39 96 41 86 73 50 66Z',
      'M14 73 50 66 37 96Z',
      'M50 66 86 73 63 96 37 96Z',
    ],
    seams: 'M50 4 50 66 63 96M19 15 35 39 4 41M81 15 65 39 96 41M4 41 50 66 96 41M14 73 50 66 86 73M37 96 50 66 63 96',
    value: [50, 59],
  },
};

const GENERIC_DIE_SHAPE = {
  ...DIE_SHAPES[10],
  className: 'dice-d100',
};

export default function DiceRollDialog({ request, onComplete }) {
  const [mode, setMode] = useState('choose');
  const [physicalValues, setPhysicalValues] = useState('');
  const [faces, setFaces] = useState([]);
  const [rollingFaces, setRollingFaces] = useState([]);
  const [error, setError] = useState('');
  const physicalInputRef = useRef(null);

  useEffect(() => {
    if (!request || mode !== 'physical') return undefined;
    physicalInputRef.current?.focus();
    return undefined;
  }, [mode, request]);

  useEffect(() => {
    if (!request) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && mode !== 'rolling') onComplete(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mode, onComplete, request]);

  if (!request) return null;

  const rollVirtually = async () => {
    const results = request.dice.map((sides) => Math.floor(Math.random() * sides) + 1);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setFaces(results);
      setMode('reveal');
      await delay(120);
      onComplete({ rolls: results, manual: false });
      return;
    }
    setFaces([]);
    setRollingFaces(request.dice.map(() => '?'));
    setMode('rolling');
    const timer = window.setInterval(() => {
      setRollingFaces(request.dice.map((sides) => Math.floor(Math.random() * sides) + 1));
    }, 75);
    await delay(1320);
    window.clearInterval(timer);
    setFaces(results);
    setMode('reveal');
    await delay(320);
    onComplete({ rolls: results, manual: false });
  };

  const previewPhysical = (event) => {
    event.preventDefault();
    const values = parsePhysicalDiceResults(physicalValues, request.dice);
    if (!values) {
      setError(`Introduce ${request.dice.length} resultado${request.dice.length === 1 ? '' : 's'} válido${request.dice.length === 1 ? '' : 's'} en el orden indicado.`);
      return;
    }
    setFaces(values);
    setRollingFaces([]);
    setError('');
    setMode('confirm');
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-sm backdrop-blur-sm">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="dice-roll-title"
        className="modal-enter w-full max-w-[28rem] rounded-xl border border-accent-gold/45 bg-surface-1 p-lg shadow-2xl"
      >
        <div className="flex items-start justify-between gap-sm">
          <div>
            <p className="text-label-sm uppercase tracking-widest text-accent-gold">Tirada</p>
            <h2 id="dice-roll-title" className="mt-xs text-title-lg font-bold text-text-primary">
              {request.title || 'Tirada de dados'}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Cancelar tirada"
            onClick={() => onComplete(null)}
            disabled={mode === 'rolling'}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded text-text-secondary hover:bg-surface-2 disabled:opacity-50"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        <div
          className="dice-table my-lg flex max-h-44 min-h-32 flex-wrap items-center justify-center gap-md overflow-y-auto rounded-lg px-sm py-md"
          aria-live="polite"
          aria-label={mode === 'rolling' ? 'Dados rodando' : faces.length ? `Resultados: ${faces.join(', ')}` : 'Dados listos para tirar'}
        >
          {request.dice.map((sides, index) => {
            const face = mode === 'rolling'
              ? rollingFaces[index] ?? '?'
              : faces[index] ?? '?';
            const shape = DIE_SHAPES[sides] || GENERIC_DIE_SHAPE;
            const animationClass = mode === 'rolling'
              ? 'dice-roll'
              : mode === 'reveal' || mode === 'confirm'
                ? 'dice-reveal'
                : '';
            return (
              <div
                key={`${request.id}-${index}`}
                className={`dice-stage ${shape.className} ${animationClass}`}
                style={{ animationDelay: mode === 'rolling' ? `${index * 70}ms` : undefined }}
              >
                <svg
                  className="dice-art"
                  viewBox="0 0 100 108"
                  role="img"
                  aria-label={`dado de ${sides} caras: ${face}`}
                >
                  <path className="dice-outline" d={shape.outline} />
                  {shape.faces.map((path, faceIndex) => (
                    <path
                      key={path}
                      className={`dice-facet dice-facet-${faceIndex % 3}`}
                      d={path}
                    />
                  ))}
                  <path className="dice-seams" d={shape.seams} />
                  <text className="dice-value" x={shape.value[0]} y={shape.value[1]}>{face}</text>
                  <path className="dice-shine" d={shape.shine || 'M18 26 47 9M15 31l-.5 10'} />
                </svg>
                <span className="dice-side-label">d{sides}</span>
                <span className="dice-shadow" aria-hidden="true" />
              </div>
            );
          })}
        </div>

        {mode === 'choose' && (
          <div className="grid gap-sm sm:grid-cols-2">
            <button
              type="button"
              onClick={rollVirtually}
              className="min-h-12 rounded-lg bg-accent-gold px-md font-bold text-on-accent-gold hover:brightness-110"
            >
              Tirar dados
            </button>
            <button
              type="button"
              onClick={() => setMode('physical')}
              className="min-h-12 rounded-lg border border-accent-gold/45 bg-surface-2 px-md font-semibold text-accent-gold hover:bg-surface-hover"
            >
              Usar dados físicos
            </button>
          </div>
        )}

        {mode === 'physical' && (
          <form onSubmit={previewPhysical} className="flex flex-col gap-sm">
            <label htmlFor="physical-dice-values" className="text-body-sm text-text-secondary">
              Introduce los resultados en orden, separados por comas
            </label>
            <input
              ref={physicalInputRef}
              id="physical-dice-values"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={physicalValues}
              onChange={(event) => setPhysicalValues(event.target.value)}
              placeholder={request.dice.map((sides) => `1–${sides}`).join(', ')}
              className="min-h-12 rounded-lg border-subtle bg-surface-2 px-md text-body-md text-text-primary"
              aria-describedby={error ? 'physical-dice-error' : 'physical-dice-help'}
            />
            <p id="physical-dice-help" className="text-label-sm text-text-muted">
              {request.dice.map((sides, index) => `d${sides}${index < request.dice.length - 1 ? ' · ' : ''}`).join('')}
            </p>
            {error && <p id="physical-dice-error" role="alert" className="text-label-sm text-semantic-danger">{error}</p>}
            <div className="grid grid-cols-2 gap-sm">
              <button
                type="button"
                onClick={() => { setError(''); setMode('choose'); }}
                className="min-h-11 rounded-lg bg-surface-2 px-md text-body-sm text-text-primary"
              >
                Volver
              </button>
              <button
                type="submit"
                className="min-h-11 rounded-lg bg-accent-gold px-md font-bold text-on-accent-gold"
              >
                Revisar resultado
              </button>
            </div>
          </form>
        )}

        {mode === 'confirm' && (
          <div className="flex flex-col gap-sm">
            <p className="text-center text-body-sm text-text-secondary">
              Resultado físico: <strong className="text-text-primary">{faces.join(', ')}</strong>. No se añadirá al registro de tiradas.
            </p>
            <div className="grid grid-cols-2 gap-sm">
              <button
                type="button"
                onClick={() => { setFaces([]); setError(''); setMode('physical'); }}
                className="min-h-11 rounded-lg bg-surface-2 px-md text-body-sm text-text-primary"
              >
                Corregir
              </button>
              <button
                type="button"
                onClick={() => onComplete({ rolls: faces, manual: true })}
                className="min-h-11 rounded-lg bg-accent-gold px-md font-bold text-on-accent-gold"
              >
                Usar resultado
              </button>
            </div>
          </div>
        )}

        {mode === 'rolling' && (
          <p className="text-center text-body-sm text-text-secondary">Los dados ruedan…</p>
        )}
      </section>
    </div>
  );
}
